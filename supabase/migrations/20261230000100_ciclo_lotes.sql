-- 09.1-D. Uso autorizado somente em bancos locais descartáveis de teste.
-- O código e o UUID existentes continuam reservados, inclusive após o encerramento.
alter table core.permissions drop constraint permissions_action_check,
 add constraint permissions_action_check check(action in ('read','create','offline') or
 (resource='animals' and action in ('edit','exit')) or
 (resource='lots' and action in ('edit','close','reopen')));
insert into core.permissions(resource,action) values ('lots','edit'),('lots','close'),('lots','reopen');

alter table core.lots
 add column description text check(length(btrim(description)) between 1 and 180),
 add column purpose text check(length(btrim(purpose)) between 1 and 80),
 add column category text check(length(btrim(category)) between 1 and 80),
 add column phase text check(phase in ('Cria','Recria','Engorda')),
 add column notes text check(length(btrim(notes)) between 1 and 240);
create index active_lot_purpose on core.lots(property_id,purpose) where closed_at is null;

create table core.lot_changes (
 property_id uuid not null,lot_id uuid not null,event_id uuid not null,
 version bigint not null check(version>1),
 action text not null check(action in ('edit','close','reopen')),
 reason text, prior jsonb not null, subsequent jsonb not null,
 primary key(property_id,lot_id,version),unique(property_id,event_id),
 foreign key(property_id,lot_id) references core.lots(property_id,id),
 foreign key(property_id,event_id) references core.events(property_id,id),
 check((action='edit')=(reason is null)),
 check(length(btrim(reason)) between 1 and 240),
 check(prior<>subsequent),
 check(case action when 'edit' then prior->'closed_at'=subsequent->'closed_at'
  when 'close' then prior->>'closed_at' is null and subsequent->>'closed_at' is not null
  else prior->>'closed_at' is not null and subsequent->>'closed_at' is null end)
);
alter table core.lot_changes enable row level security;
alter table core.lot_changes force row level security;
revoke all on core.lot_changes from public,anon,authenticated;
grant select,insert on core.lot_changes to vda_writer;
grant update(name,description,purpose,category,phase,notes,closed_at,version) on core.lots to vda_writer;
create policy lot_log_read on core.lot_changes for select to vda_writer
 using(private.can(property_id,'lots','read'));
create policy lot_log_write on core.lot_changes for insert to vda_writer
 with check(private.can(property_id,'lots',action) and private.can(property_id,'lots','read'));
create policy lot_update on core.lots for update to vda_writer
 using(private.can(property_id,'lots','read') and (private.can(property_id,'lots','edit')
    or private.can(property_id,'lots','close') or private.can(property_id,'lots','reopen')))
 with check(private.can(property_id,'lots','read') and private.can(property_id,'lots','offline'));
create policy lot_event on core.events for insert to vda_writer
 with check(kind='lots' and actor_id=auth.uid() and (private.can(property_id,'lots','edit')
    or private.can(property_id,'lots','close') or private.can(property_id,'lots','reopen')));

-- Os comandos, inclusive os antigos, tomam o mesmo bloqueio em sync_heads.
-- Admitir nomes coincidentes legados, sem autorizar novos homônimos ativos.
create function private.lot_name(value text) returns text
language sql immutable strict set search_path='' as $$
 select lower(translate(btrim(regexp_replace(value,'[[:space:]]+',' ','g')),
     'ÁÀÂÃÉÊÍÓÔÕÚÜÇ','áàâãéêíóôõúüç'))
$$;
create function private.guard_lot() returns trigger language plpgsql set search_path='' as $$
begin
 if new.closed_at is null and (tg_op='INSERT' or old.closed_at is not null or old.name<>new.name)
   and exists(select from core.lots l where l.property_id=new.property_id and l.id<>new.id
    and l.closed_at is null and private.lot_name(l.name)=private.lot_name(new.name))
 then raise exception 'lot_name' using errcode='23505'; end if;
 if tg_op='UPDATE' then
   if new.version<>old.version+1 or
     not private.can(new.property_id,'lots',case when old.closed_at is not distinct from new.closed_at
       then 'edit' when new.closed_at is null then 'reopen' else 'close' end)
    then raise exception 'denied' using errcode='42501'; end if;
   if old.closed_at is distinct from new.closed_at and new.closed_at is not null then
     if not private.can(new.property_id,'movements','read') or not private.can(new.property_id,'animals','read')
      then raise exception 'denied' using errcode='42501'; end if;
     if exists(select from core.lot_memberships m where m.property_id=new.property_id
       and m.lot_id=new.id and (upper_inf(m.valid_period) or upper(m.valid_period)>new.closed_at))
      then raise exception 'lot_occupied' using errcode='23514'; end if;
   end if;
 end if;
 return new;
end $$;
create trigger guard_lot before insert or update on core.lots for each row execute function private.guard_lot();

-- Uma entrada represada durante o encerramento não vale no ciclo reativado.
create function private.check_lot_cycle() returns trigger language plpgsql set search_path='' as $$
begin
 if new.to_lot_id is not null and exists(
  select from core.lot_changes c join core.events e on (e.property_id,e.id)=(c.property_id,c.event_id)
  join core.events m on m.property_id=c.property_id and m.id=new.event_id
  where c.property_id=new.property_id and c.lot_id=new.to_lot_id and c.action='reopen'
    and m.occurred_at<e.occurred_at)
 then raise exception 'closed_cycle' using errcode='23514'; end if;
 return new;
end $$;
create trigger check_lot_cycle before insert on core.movements for each row execute function private.check_lot_cycle();

create function private.lot_values(l core.lots) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('name',l.name,'description',l.description,'purpose',l.purpose,
  'category',l.category,'phase',l.phase,'notes',l.notes,'active',l.closed_at is null,'closed_at',l.closed_at)
$$;
revoke execute on function private.lot_values(core.lots),private.lot_name(text),private.guard_lot(),private.check_lot_cycle()
 from public,anon,authenticated;
grant execute on function private.lot_values(core.lots),private.lot_name(text) to vda_writer;

grant create on schema private,api to vda_writer;
create function private.change_lot(cmd jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 p uuid:=(cmd->>'property_id')::uuid; op uuid:=(cmd->>'op_id')::uuid; uid uuid:=auth.uid();
 d jsonb:=cmd->'data'; detail jsonb:=d->'detail'; ref uuid:=(d->>'id')::uuid;
 act text:=d->>'action'; why text:=d->>'reason'; expected bigint:=(d->>'base_version')::bigint;
 stamp timestamptz:=(cmd->>'occurred_at')::timestamptz; digest_cmd bytea:=sha256(convert_to(cmd::text,'UTF8'));
 who record; prior private.receipts%rowtype; l core.lots%rowtype; ev uuid:=gen_random_uuid();
 seq bigint; problem text; actual bigint; original jsonb; updated jsonb; last_action timestamptz;
 keys text[]:=array['name','purpose','category','phase','notes','description'];
begin
 if not coalesce(cmd->'schema_version'='1'::jsonb and cmd->'depends_on'='null'::jsonb
   and cmd-array['schema_version','kind','data','occurred_at','access_revision','depends_on','op_id','property_id','actor_id','device_id']='{}'
   and op::text ~ '^.{14}4.{3}-[89ab]' and ref::text ~ '^.{14}4.{3}-[89ab]' and p is not null
   and cmd->>'occurred_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}[.][0-9]{3}Z$'
   and isfinite(stamp) and stamp<=clock_timestamp()+interval '5 minutes'
   and octet_length(cmd::text)<=4096 and jsonb_typeof(d)='object'
   and jsonb_typeof(d->'base_version')='string' and d->>'base_version' ~ '^[1-9][0-9]{0,17}$'
   and case when act='edit' then
     d-array['id','action','base_version','detail']='{}' and jsonb_typeof(detail)='object'
     and detail ?& keys and detail-keys='{}' and detail->>'name' is not null
     and not exists(select from jsonb_each(detail) x where jsonb_typeof(x.value) not in ('null','string')
        or (detail->>x.key)<>btrim(detail->>x.key) or (detail->>x.key) ~ '[[:cntrl:]]')
   else act in ('close','reopen') and d-array['id','action','base_version','reason','confirmed']='{}'
     and d->'confirmed'='true'::jsonb and jsonb_typeof(d->'reason')='string'
     and why=btrim(why) and length(why) between 1 and 240 and why !~ '[[:cntrl:]]' end,false)
 then raise exception 'invalid_command' using errcode='22023'; end if;
 perform 1 from private.sync_heads where property_id=p for update;
 select * into who from private.scope(p);
 if not found or uid::text is distinct from cmd->>'actor_id' or who.device::text is distinct from cmd->>'device_id'
  or who.revision is distinct from cmd->>'access_revision'
  or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
  or not private.can(p,'lots','read') or not private.can(p,'lots','offline') or not private.can(p,'lots',act)
  or (act='close' and not(private.can(p,'movements','read') and private.can(p,'movements','offline')))
 then raise exception 'denied' using errcode='42501'; end if;
 select * into prior from private.receipts where property_id=p and id=op;
 if found then
   if prior.digest<>digest_cmd then return jsonb_build_object('status','conflict','op_id',op,'reason','reused_id'); end if;
   if prior.outcome='conflict' then
    select reason into problem from private.sync_conflicts where property_id=p and operation_id=op;
    return jsonb_build_object('status','conflict','op_id',op,'id',ref,'reason',problem);
   end if;
   return jsonb_build_object('status','applied','op_id',op,'id',ref,'seq',prior.committed_seq::text);
 end if;
 select * into l from core.lots where property_id=p and id=ref for update;
 actual:=l.version;
 select e.occurred_at into last_action from core.lot_changes c join core.events e
    on (e.property_id,e.id)=(c.property_id,c.event_id)
    where c.property_id=p and c.lot_id=ref order by c.version desc limit 1;
 if actual is distinct from expected then problem:='version';
 elsif stamp<=l.opened_at or stamp<last_action or (act='close' and l.closed_at is not null)
    or (act='reopen' and (l.closed_at is null or stamp<=l.closed_at)) then problem:='lot_state';
 elsif act='close' and exists(select from core.lot_memberships m where m.property_id=p and m.lot_id=ref
      and (upper_inf(m.valid_period) or upper(m.valid_period)>stamp)) then problem:='lot_occupied';
 elsif (act='reopen' or (act='edit' and l.closed_at is null)) and exists(select from core.lots a
      where a.property_id=p and a.id<>ref and a.closed_at is null
      and private.lot_name(a.name)=private.lot_name(coalesce(detail->>'name',l.name))) then problem:='lot_name';
 end if;
 if problem is null then
  begin
   original:=private.lot_values(l);
   update core.lots set version=actual+1,
    name=case when act='edit' then detail->>'name' else name end,
    purpose=case when act='edit' then detail->>'purpose' else purpose end,
    description=case when act='edit' then detail->>'description' else description end,
    category=case when act='edit' then detail->>'category' else category end,
    phase=case when act='edit' then detail->>'phase' else phase end,
    notes=case when act='edit' then detail->>'notes' else notes end,
    closed_at=case act when 'close' then stamp when 'reopen' then null else closed_at end
    where property_id=p and id=ref and version=actual returning * into strict l;
   updated:=private.lot_values(l);
   update private.sync_heads set committed_seq=committed_seq+1 where property_id=p returning committed_seq into seq;
   insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref,committed_seq)
    values(p,op,uid,who.device,digest_cmd,'lot_change','applied',ref,seq);
   insert into core.events(property_id,id,kind,actor_id,operation_id,occurred_at) values(p,ev,'lots',uid,op,stamp);
   insert into core.lot_changes(property_id,lot_id,event_id,version,action,reason,prior,subsequent)
    values(p,ref,ev,l.version,act,why,original,updated);
   insert into private.audit_log(property_id,actor_id,operation_id,action,entity_id,changes)
    values(p,uid,op,'lot_'||act,ref,jsonb_build_object('before',original,'after',updated,
     'version',l.version,'reason',why,'event_id',ev,'device',who.device));
   return jsonb_build_object('status','applied','op_id',op,'seq',seq::text,'id',ref);
  exception when integrity_constraint_violation or data_exception then problem:='integrity';
  end;
 end if;
 insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref)
   values(p,op,uid,who.device,digest_cmd,'lot_change','conflict',ref);
 insert into private.sync_conflicts(property_id,operation_id,reason,expected_version,actual_version)
   values(p,op,problem,expected,actual);
 -- A proposta rejeitada já fica preservada se a resposta se perder.
 insert into private.review_items(property_id,operation_id,actor_id,device_id,access_revision,command,reason)
   values(p,op,uid,who.device,who.revision,cmd,problem);
 return jsonb_build_object('status','conflict','op_id',op,'id',ref,'reason',problem);
end $$;
alter function private.change_lot(jsonb) owner to vda_writer;
revoke execute on function private.change_lot(jsonb) from public,anon,authenticated;

create or replace function api.push_field(cmd jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=(cmd->>'property_id')::uuid; k text:=cmd->>'kind';
begin
 if k='lot_change' then return private.change_lot(cmd); end if;
 if k in ('register','edit','exit') then return api.record_animal(cmd); end if;
 if k in ('lots','movements') then
  perform 1 from private.sync_heads where property_id=p for update;
  if not private.can(p,'animals','read') or not private.can(p,'animals','offline')
    or not private.can(p,'lots','offline') or not private.can(p,k,'offline')
    then raise exception 'denied' using errcode='42501'; end if;
 elsif k not in ('animals','weights','identifications') or
     (k='identifications' and not coalesce((cmd->'data') ? 'action',false)) then
  raise exception 'invalid_kind' using errcode='22023';
 end if;
 return api.push_command(cmd);
end $$;
create or replace function api.file_conflict(cmd jsonb, blocker uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 p uuid:=(cmd->>'property_id')::uuid; op uuid:=(cmd->>'op_id')::uuid;
 k text:=cmd->>'kind'; d jsonb:=cmd->'data'; ref uuid:=(d->>'id')::uuid;
 digest_cmd bytea:=sha256(convert_to(cmd::text,'UTF8')); s record; issue text;
 resource text:=case when k in ('register','edit','exit') then 'animals' when k='lot_change' then 'lots' else k end;
begin
 perform 1 from private.sync_heads where property_id=p for update;
 select * into s from private.scope(p);
 if not found or s.revision is distinct from cmd->>'access_revision' or auth.uid()::text is distinct from cmd->>'actor_id'
    or s.device::text is distinct from cmd->>'device_id' or k is null
    or k not in ('animals','register','edit','exit','weights','movements','lots','identifications','lot_change')
    or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
    or not private.can(p,resource,'read') or not private.can(p,resource,'offline')
    or not private.can(p,resource,case when k in ('edit','exit') then k when k='lot_change' then d->>'action' else 'create' end)
    or (k='movements' and not (private.can(p,'lots','read') and private.can(p,'lots','offline')))
    or (d->>'tag' is not null and not(private.can(p,'identifications','create') and
         private.can(p,'identifications','read') and private.can(p,'identifications','offline')))
    then raise exception 'denied' using errcode='42501'; end if;

 if k='lot_change' and (blocker is not null or (d->>'action'='close' and
   not (private.can(p,'movements','read') and private.can(p,'movements','offline'))))
 then raise exception 'denied' using errcode='42501'; end if;
 if blocker is not null and not exists(select from private.receipts where property_id=p and id=op) then
   if not exists(select from private.receipts r where r.property_id=p and r.id=blocker and r.outcome='conflict'
     and (r.id::text=cmd->>'depends_on'
       or (k='movements' and r.kind='lots' and r.result_ref::text=d->>'to_lot_id')
       or (k in ('register','edit') and r.kind in ('register','animals') and r.result_ref::text in (d->>'sire',d->>'dam'))))
   then raise exception 'dependency' using errcode='40001'; end if;
   insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref)
     values(p,op,auth.uid(),s.device,digest_cmd,k,'conflict',ref);
   insert into private.sync_conflicts(property_id,operation_id,reason,expected_version)
     values(p,op,'dependency',(d->>'base_version')::bigint);
 end if;
 select c.reason into issue from private.receipts r
 join private.sync_conflicts c on (c.property_id,c.operation_id)=(r.property_id,r.id)
 where r.property_id=p and r.id=op and r.outcome='conflict' and r.digest=digest_cmd;
 if not found then raise exception 'receipt' using errcode='40001'; end if;
 insert into private.review_items(property_id,operation_id,actor_id,device_id,access_revision,command,reason,blocked_by)
 values(p,op,auth.uid(),s.device,s.revision,cmd,issue,case when issue='dependency' then blocker end)
 on conflict(property_id,operation_id) do nothing;
 return op;
end $$;

-- Nova leitura sobre a cópia autorizada. Manter os contratos anteriores para os aparelhos em atualização.
create function api.herd_with_lots(p uuid,revision text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; logs jsonb; owner_access boolean; me uuid:=auth.uid();
begin
 result:=api.animal_snapshot_with_age(p,revision);
 if not (private.can(p,'lots','read') and private.can(p,'lots','offline')) then return result; end if;
 select is_owner into owner_access from private.scope(p);
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into logs from (
  select c.lot_id,e.operation_id as op_id,case when owner_access or e.actor_id=me then e.actor_id end as actor_id,
    c.version::text as version,e.occurred_at as at,e.recorded_at,c.action,c.reason,c.prior as before,c.subsequent as after
   from core.lot_changes c join core.events e on (e.property_id,e.id)=(c.property_id,c.event_id)
   where c.property_id=p order by e.recorded_at,c.version limit 10001
 ) x;
 if jsonb_array_length(logs)>10000 then raise exception 'snapshot_limit' using errcode='54000'; end if;
 return result || jsonb_build_object('lot_events',logs,'lots',
    coalesce((select jsonb_agg(j.item || private.lot_values(l) || jsonb_build_object(
      'version',l.version::text,'opened_at',l.opened_at,
      'created_by',case when owner_access or l.created_by=me then l.created_by end) order by j.n)
      from jsonb_array_elements(result->'lots') with ordinality j(item,n)
      join core.lots l on l.property_id=p and l.id=(j.item->>'id')::uuid),'[]'));
end $$;
alter function api.herd_with_lots(uuid,text) owner to vda_writer;
revoke execute on function api.herd_with_lots(uuid,text) from public,anon;
grant execute on function api.herd_with_lots(uuid,text) to authenticated;
revoke create on schema private,api from vda_writer;
