-- 09.1-C. Mantém os UUIDs, vigências, recibos e comandos antigos. Não reescreve dados.
alter table core.animal_ids drop constraint animal_ids_kind_check,
 add constraint animal_ids_kind_check check(kind in ('ear_tag','chip','electronic','alternative'));
create index identifier_history on core.animal_ids(property_id,value_normalized);

-- Todas as rotas de escrita já serializam na cabeça da propriedade. A verificação
-- inclui as vigências encerradas e os cadastros antigos, sem deduplicá-los.
create function private.reserve_identifier() returns trigger
language plpgsql set search_path='' as $$
begin
 if not private.can(new.property_id,'identifications','read') or
    not private.can(new.property_id,'animals','read') then
   raise exception 'denied' using errcode='42501';
 end if;
 if exists(select from core.animal_ids where property_id=new.property_id and
      value_normalized=new.value_normalized) then
   raise exception 'identifier_reserved' using errcode='23505';
 end if;
 return new;
end $$;
revoke execute on function private.reserve_identifier() from public,anon,authenticated;
create trigger reserve_identifier before insert on core.animal_ids
 for each row execute function private.reserve_identifier();

create table core.identification_changes (
 property_id uuid not null,
 animal_id uuid not null,
 event_id uuid not null,
 version bigint not null check(version>1),
 kind text not null check(kind in ('ear_tag','chip','electronic','alternative')),
 action text not null check(action in ('assign','replace','lost','damaged','primary')),
 previous text, value text,
 primary key(property_id,event_id),
 unique(property_id,animal_id,version),
 foreign key(property_id,event_id,animal_id) references core.event_animals,
 check((action='assign')=(previous is null)),
 check((action in ('assign','replace'))=(value is not null))
);
alter table core.identification_changes enable row level security;
alter table core.identification_changes force row level security;
revoke all on core.identification_changes from public,anon,authenticated;
grant select,insert on core.identification_changes to vda_writer;
create policy identity_view on core.identification_changes for select to vda_writer
 using(private.can(property_id,'animals','read') and private.can(property_id,'identifications','read'));
create policy identity_log on core.identification_changes for insert to vda_writer
 with check(private.can(property_id,'animals','read') and private.can(property_id,'identifications','create'));

-- O comando original recebe o formato estendido apenas para identificações.
-- A versão e o valor anterior são conferidos antes de encerrar a vigência.
grant create on schema api to vda_writer;
create or replace function api.push_command(cmd jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  p uuid := (cmd->>'property_id')::uuid;
  op uuid := (cmd->>'op_id')::uuid;
  uid uuid := auth.uid();
  who record;
  k text := cmd->>'kind';
  d jsonb := cmd->'data';
  ref uuid := (d->>'id')::uuid;
  animal uuid := (d->>'animal_id')::uuid;
  ev uuid := case when k in ('animals','lots') then gen_random_uuid() else ref end;
  moment timestamptz := (cmd->>'occurred_at')::timestamptz;
  expected bigint := (d->>'base_version')::bigint;
  actual bigint;
  born date;
  prev private.receipts%rowtype;
  hash bytea := sha256(convert_to(cmd::text,'UTF8'));
  seq bigint;
  problem text;
  prior uuid;
  last_change timestamptz;
  next_lot uuid;
  fields text[];
  extended boolean := k='identifications' and d ? 'action';
  current_value text;
  started timestamptz;
begin
  if not coalesce(jsonb_typeof(cmd)='object' and jsonb_typeof(d)='object'
    and cmd->'schema_version'='1'::jsonb and cmd ?& array['depends_on','actor_id','access_revision']
    and cmd-array['op_id','property_id','actor_id','device_id','access_revision','kind','data','occurred_at','depends_on','schema_version']='{}'::jsonb
    and p is not null and op::text ~ '^.{14}4.{3}-[89ab]' and ref::text ~ '^.{14}4.{3}-[89ab]'
    and isfinite(moment) and moment<=clock_timestamp()+interval '5 minutes'
    and cmd->>'occurred_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,3})?Z$'
    and octet_length(cmd::text)<=4096,false)
    then raise exception 'invalid_command' using errcode='22023'; end if;

  -- Mesma ordem de bloqueio usada pela administração.
  perform 1 from private.sync_heads where property_id=p for update;
  select * into who from private.scope(p);
  if not found or uid::text is distinct from cmd->>'actor_id'
    or who.device::text is distinct from cmd->>'device_id'
    or who.revision is distinct from cmd->>'access_revision'
    or not private.can(p,k,'read') or not private.can(p,k,'create')
    or (k<>'lots' and not private.can(p,'animals','read'))
    or (k='movements' and not private.can(p,'lots','read'))
    or (extended and not (private.can(p,'animals','offline') and private.can(p,k,'offline')))
    or (k in ('animals','weights') and (not private.can(p,k,'offline') or not private.can(p,'animals','offline')))
    then raise exception 'denied' using errcode='42501'; end if;

  select * into prev from private.receipts where property_id=p and id=op;
  if found then
    if prev.digest<>hash then return jsonb_build_object('status','conflict','reason','reused_id','op_id',op); end if;
    return jsonb_build_object('status',prev.outcome,'op_id',op,'seq',prev.committed_seq::text,'id',prev.result_ref);
  end if;
  -- Uma operação anterior não pode ser inferida por chave de outro usuário.
  if cmd->>'depends_on' is not null and not exists(
    select from private.receipts where property_id=p and id=(cmd->>'depends_on')::uuid and outcome='applied')
    then problem:='dependency'; end if;

  fields:=case k
    when 'animals' then array['id','sex','born_on']
    when 'weights' then array['id','animal_id','base_version','weight_kg','method','source_ref']
    when 'identifications' then array['id','animal_id','base_version','type','value']
    when 'lots' then array['id','code','name']
    when 'movements' then array['id','animal_id','base_version','from_lot_id','to_lot_id','reason']
  end;
  if extended then
    fields:=fields||array['action','previous'];
    if not coalesce(expected>0 and animal is not null
        and d->>'type' in ('ear_tag','electronic','chip','alternative')
        and d->>'action' in ('assign','replace','lost','damaged','primary')
        and (d->>'action'='assign')=(d->>'previous' is null)
        and (d->>'action' in ('assign','replace'))=(d->>'value' is not null)
        and (d->>'value' is null or d->>'value' ~ '^[A-Z0-9_-]{1,48}$')
        and (d->>'previous' is null or d->>'previous' ~ '^[A-Z0-9_-]{1,48}$'),false)
      then raise exception 'invalid_identifier' using errcode='22023'; end if;
  end if;
  if fields is null or not (d ?& fields) or d-fields<>'{}'::jsonb
     or exists(select from jsonb_each(d) where jsonb_typeof(value) not in ('string','null'))
     or (k='weights' and not coalesce((d->>'weight_kg') ~ '^[0-9]{1,9}([.][0-9]{1,3})?$',false))
     or (k='animals' and d->>'born_on' is not null and d->>'born_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
     then raise exception 'invalid_payload' using errcode='22023'; end if;
  if k='animals' then
    animal:=ref;
    born:=(d->>'born_on')::date;
  elsif k<>'lots' then
    select version,born_on into actual,born from core.animals
      where property_id=p and id=animal and current_status='active' for update;
    if not found or expected is null or expected<>actual then problem:='version'; end if;
  end if;
  if born>(moment at time zone 'UTC')::date then problem:='before_birth'; end if;

  if problem is null then
    begin
      update private.sync_heads set committed_seq=committed_seq+1 where property_id=p returning committed_seq into seq;
      insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref,committed_seq)
        values(p,op,uid,who.device,hash,k,'applied',ref,seq);
      insert into core.events(property_id,id,kind,actor_id,operation_id,occurred_at)
        values(p,ev,k,uid,op,moment);
      if k='animals' then
        insert into private.animal_registry(id) values(ref);
        insert into core.animals(property_id,id,sex,born_on,created_by) values(p,ref,d->>'sex',born,uid);
      elsif k='lots' then
        insert into core.lots(property_id,id,code,name,opened_at,created_by)
          values(p,ref,d->>'code',d->>'name',moment,uid);
      else
        update core.animals set version=version+1 where property_id=p and id=animal and version=expected;
        if not found then raise exception 'version' using errcode='23514'; end if;
      end if;
      if animal is not null then
        insert into core.event_animals values(p,ev,animal);
      end if;
      if k='weights' then
        if exists(select from core.weights w join core.events e on e.id=w.event_id and e.property_id=w.property_id
            where w.property_id=p and w.animal_id=animal and e.occurred_at=moment
              and w.weight_kg=(d->>'weight_kg')::numeric) then
          raise exception 'possible_duplicate' using errcode='23514';
        end if;
        insert into core.weights values(p,ev,animal,(d->>'weight_kg')::numeric,d->>'method',d->>'source_ref');
      elsif k='identifications' then
        select value_normalized,lower(valid_period) into current_value,started
          from core.animal_ids where property_id=p and animal_id=animal and kind=d->>'type' and upper_inf(valid_period);
        if (extended and current_value is distinct from d->>'previous') or started>=moment then
          raise exception 'changed_identifier' using errcode='23514';
        end if;
        if not extended or d->>'action'<>'primary' then
          update core.animal_ids set valid_period=tstzrange(lower(valid_period),moment,'[)')
            where property_id=p and animal_id=animal and kind=d->>'type' and upper_inf(valid_period);
          if not extended or d->>'value' is not null then
            insert into core.animal_ids(property_id,animal_id,kind,value_normalized,valid_period,event_id)
              values(p,animal,d->>'type',d->>'value',tstzrange(moment,null,'[)'),ev);
          end if;
        end if;
        if extended then
          insert into core.identification_changes(property_id,animal_id,event_id,version,kind,action,previous,value)
            values(p,animal,ev,actual+1,d->>'type',d->>'action',current_value,d->>'value');
        end if;
      elsif k='movements' then
        next_lot:=(d->>'to_lot_id')::uuid;
        select m.to_lot_id,e.occurred_at into prior,last_change from core.movements m
          join core.events e on (e.property_id,e.id)=(m.property_id,m.event_id)
          where m.property_id=p and m.animal_id=animal order by e.occurred_at desc limit 1;
        if prior is distinct from (d->>'from_lot_id')::uuid or last_change>=moment
          or (next_lot is not null and not exists(select from core.lots
            where id=next_lot and property_id=p and opened_at<=moment and closed_at is null))
          then raise exception 'invalid_movement' using errcode='23514'; end if;
        insert into core.movements values(p,ev,animal,prior,next_lot,d->>'reason');
        update core.lot_memberships set valid_period=tstzrange(lower(valid_period),moment,'[)'),end_event_id=ev
          where property_id=p and animal_id=animal and upper_inf(valid_period);
        if next_lot is not null then
          insert into core.lot_memberships(property_id,animal_id,lot_id,valid_period,start_event_id)
            values(p,animal,next_lot,tstzrange(moment,null,'[)'),ev);
        end if;
      end if;
      insert into private.audit_log(property_id,actor_id,operation_id,action,entity_id,changes)
        values(p,uid,op,k,ref,jsonb_build_object('event_id',ev,'version_before',actual));
      return jsonb_build_object('status','applied','op_id',op,'seq',seq::text,'id',ref);
    exception
      when integrity_constraint_violation or data_exception then
        problem:='integrity';
    end;
  end if;
  insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref)
    values(p,op,uid,who.device,hash,k,'conflict',ref)
    on conflict(property_id,id) do nothing;
  if found then
    insert into private.sync_conflicts(property_id,operation_id,reason,expected_version,actual_version)
      values(p,op,problem,expected,actual);
  end if;
  return jsonb_build_object('status','conflict','op_id',op,'id',ref,'reason',problem);
end $$;
create or replace function api.push_field(cmd jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=(cmd->>'property_id')::uuid; k text:=cmd->>'kind';
begin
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
 resource text:=case when k in ('register','edit','exit') then 'animals' else k end;
begin
 perform 1 from private.sync_heads where property_id=p for update;
 select * into s from private.scope(p);
 if not found or s.revision is distinct from cmd->>'access_revision' or auth.uid()::text is distinct from cmd->>'actor_id'
    or s.device::text is distinct from cmd->>'device_id' or k is null
    or k not in ('animals','register','edit','exit','weights','movements','lots','identifications')
    or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
    or not private.can(p,resource,'read') or not private.can(p,resource,'offline')
    or not private.can(p,resource,case when k in ('edit','exit') then k else 'create' end)
    or (k='movements' and not (private.can(p,'lots','read') and private.can(p,'lots','offline')))
    or (d->>'tag' is not null and not(private.can(p,'identifications','create') and
         private.can(p,'identifications','read') and private.can(p,'identifications','offline')))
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

-- Cópia enriquecida para a nova versão. As rotas anteriores permanecem disponíveis.
create function api.animal_snapshot(p uuid,revision text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; tags boolean; lots boolean; moves boolean; owner_access boolean; me uuid:=auth.uid();
begin
 result:=api.field_snapshot(p,revision);
 select is_owner into owner_access from private.scope(p);
 tags:=private.can(p,'identifications','offline') and private.can(p,'identifications','read');
 lots:=private.can(p,'lots','offline') and private.can(p,'lots','read');
 moves:=lots and private.can(p,'movements','offline') and private.can(p,'movements','read');
 select result || jsonb_build_object(
   'weights',coalesce((select jsonb_agg(w.item || jsonb_build_object('actor_id',
       case when owner_access or e.actor_id=me then e.actor_id end) order by w.n)
     from jsonb_array_elements(result->'weights') with ordinality w(item,n)
     join core.events e on e.property_id=p and e.id=(w.item->>'id')::uuid),'[]'),
   'animals',coalesce((select jsonb_agg(to_jsonb(a)) from (
     select id,sex,born_on,version::text,current_status as status from core.animals where property_id=p order by id limit 2001
    ) a),'[]'),
   'records',coalesce((select jsonb_agg(to_jsonb(r)) from (
     select a.animal_id,a.version::text,a.action,a.sex,a.born_on,a.entered_on,a.exit_on,a.reason,a.breed,a.category,
       a.phase,a.origin,a.sire,a.dam,e.operation_id as op_id,e.occurred_at as at,
       case when owner_access or e.actor_id=me then e.actor_id end as actor_id
     from core.animal_records a join core.events e on (a.property_id,a.event_id)=(e.property_id,e.id)
     where a.property_id=p order by a.animal_id,a.version limit 10001
   ) r),'[]'),
   'tags',case when tags then coalesce((select jsonb_agg(to_jsonb(i)) from (
      select i.animal_id,i.kind,i.value_normalized as value,lower(i.valid_period) as since,upper(i.valid_period) as until,
        e.operation_id as op_id,case when owner_access or e.actor_id=me then e.actor_id end as actor_id
      from core.animal_ids i join core.events e on (e.property_id,e.id)=(i.property_id,i.event_id)
      where i.property_id=p order by lower(i.valid_period),i.id limit 10001
    ) i),'[]') else '[]'::jsonb end,
   'identity_events',case when tags then coalesce((select jsonb_agg(to_jsonb(c)) from (
      select a.animal_id,a.version::text,a.action,a.kind as type,a.previous,a.value,e.operation_id as op_id,
        e.occurred_at as at,case when owner_access or e.actor_id=me then e.actor_id end as actor_id
      from core.identification_changes a join core.events e on (e.property_id,e.id)=(a.property_id,a.event_id)
      where a.property_id=p order by a.animal_id,a.version limit 10001
    ) c),'[]') else '[]'::jsonb end,
   'lots',case when lots then coalesce((select jsonb_agg(to_jsonb(l)) from (
      select id,name,code,closed_at is null as active from core.lots where property_id=p order by code limit 2001
   ) l),'[]') else '[]'::jsonb end,
   'moves',case when moves then coalesce((select jsonb_agg(to_jsonb(m)) from (
      select a.animal_id,a.from_lot_id,a.to_lot_id,a.reason,e.occurred_at as at,a.event_id as id,
       case when owner_access or e.actor_id=me then e.actor_id end as actor_id
      from core.movements a join core.events e on (a.property_id,a.event_id)=(e.property_id,e.id)
      where a.property_id=p order by e.occurred_at limit 10001
   ) m),'[]') else '[]'::jsonb end
 ) into result;
 if jsonb_array_length(result->'animals')>2000 or jsonb_array_length(result->'lots')>2000
   or jsonb_array_length(result->'records')>10000 or jsonb_array_length(result->'tags')>10000
   or jsonb_array_length(result->'identity_events')>10000 or jsonb_array_length(result->'moves')>10000 then raise exception 'snapshot_limit' using errcode='54000'; end if;
 return result;
end $$;
alter function api.animal_snapshot(uuid,text) owner to vda_writer;
grant usage on schema api to vda_writer;
revoke execute on function api.animal_snapshot(uuid,text) from public,anon;
grant execute on function api.animal_snapshot(uuid,text) to authenticated;

revoke create on schema api from vda_writer;
