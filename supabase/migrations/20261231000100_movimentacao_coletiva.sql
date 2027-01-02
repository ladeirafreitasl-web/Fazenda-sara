-- 09.1-E · uso exclusivo em bancos locais descartáveis de teste.
-- Uma operação, um evento e N linhas em event_animals, movements e lot_memberships.
alter table core.events
 add column group_size integer,
 add column group_notes text,
 add constraint movement_group_header check (
   (group_size is null and group_notes is null) or
   (kind='movements' and group_size is not null and group_size between 1 and 2000
    and id=operation_id and (group_notes is null or length(btrim(group_notes)) between 1 and 240)));
create index group_events on core.events(property_id,recorded_at) where group_size is not null;
-- Conservar as propostas inteiras, inclusive grupos que ultrapassam os 4 KiB individuais.
alter table private.review_items drop constraint review_items_command_check,
 add constraint review_items_command_check check(jsonb_typeof(command)='object' and
   octet_length(command::text)<=case when command->>'kind'='group_move' then 524288 else 4096 end);

grant create on schema private,api to vda_writer;
create function private.move_group(cmd jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 p uuid:=(cmd->>'property_id')::uuid; op uuid:=(cmd->>'op_id')::uuid; uid uuid:=auth.uid();
 d jsonb:=cmd->'data'; members jsonb:=d->'members'; full_lots jsonb:=d->'whole_lots';
 dest uuid:=(d->>'to_lot_id')::uuid; prereq uuid:=(cmd->>'depends_on')::uuid;
 stamp timestamptz:=(cmd->>'occurred_at')::timestamptz; n integer:=jsonb_array_length(members);
 fingerprint bytea:=sha256(convert_to(cmd::text,'UTF8'));
 who record; prior private.receipts%rowtype; problem text; seq bigint; affected integer;
 keys text[]:=array['members','whole_lots','to_lot_id','to_version','reason','notes','id'];
 version_rule text:='^[1-9][0-9]{0,17}$';
 uuid_rule text:='^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
begin
 if not coalesce(jsonb_typeof(cmd)='object' and cmd->'schema_version'='1'::jsonb
    and cmd ? 'depends_on' and (prereq is null or cmd->>'depends_on' ~ uuid_rule)
    and cmd-array['schema_version','kind','data','occurred_at','access_revision','depends_on','op_id','property_id','actor_id','device_id']='{}'
    and p is not null and op::text=d->>'id' and cmd->>'op_id' ~ uuid_rule
    and cmd->>'occurred_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}[.][0-9]{3}Z$'
    and isfinite(stamp) and stamp<=clock_timestamp()+interval '5 minutes'
    and octet_length(cmd::text)<=524288 and jsonb_typeof(d)='object'
    and d ?& keys and d-keys='{}' and n between 1 and 2000
    and jsonb_typeof(full_lots)='array' and jsonb_array_length(full_lots)<=n
    and ((dest is null and d->'to_version'='null' and prereq is null) or
      (dest is not null and d->>'to_lot_id' ~ uuid_rule and jsonb_typeof(d->'to_version')='string'
       and d->>'to_version' ~ version_rule))
    and jsonb_typeof(d->'reason')='string' and jsonb_typeof(d->'notes') in ('null','string')
    and not exists(select from jsonb_each_text(d) t where t.key in ('notes','reason')
       and (length(t.value) not between 1 and 240 or t.value<>btrim(t.value) or t.value ~ '[[:cntrl:]]'))
    and not exists(select from jsonb_array_elements(members) j where not coalesce(
       jsonb_typeof(j)='object' and j-array['animal_id','base_version','from_lot_id']='{}'
       and j->>'animal_id' ~ uuid_rule and jsonb_typeof(j->'base_version')='string'
       and j->>'base_version' ~ version_rule and j ? 'from_lot_id'
       and (j->'from_lot_id'='null' or j->>'from_lot_id' ~ uuid_rule),false))
    and not exists(select from jsonb_array_elements_text(full_lots) f
      where f is null or f !~ uuid_rule or not exists(select from jsonb_array_elements(members) m where m->>'from_lot_id'=f))
    and jsonb_array_length(full_lots)=(select count(distinct f) from jsonb_array_elements_text(full_lots) f)
    and n=(select count(distinct m->>'animal_id') from jsonb_array_elements(members) m)
    and not exists(select from jsonb_array_elements(members) m where (m->>'from_lot_id')::uuid is not distinct from dest)
   ,false) then raise exception 'invalid_group' using errcode='22023'; end if;

 -- Mesmo bloqueio das movimentações individuais e dos encerramentos.
 perform 1 from private.sync_heads where property_id=p for update;
 select * into who from private.scope(p);
 if not found or uid::text is distinct from cmd->>'actor_id' or who.device::text is distinct from cmd->>'device_id'
   or who.revision is distinct from cmd->>'access_revision'
   or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
   or not private.can(p,'lots','read') or not private.can(p,'lots','offline')
   or not private.can(p,'movements','read') or not private.can(p,'movements','offline')
   or not private.can(p,'movements','create')
 then raise exception 'denied' using errcode='42501'; end if;
 select * into prior from private.receipts where property_id=p and id=op;
 if found then
   if prior.digest<>fingerprint then return jsonb_build_object('status','conflict','op_id',op,'reason','reused_id'); end if;
   if prior.outcome='conflict' then
     select reason into problem from private.sync_conflicts where property_id=p and operation_id=op;
     return jsonb_build_object('status','conflict','op_id',op,'id',op,'reason',problem);
   end if;
   return jsonb_build_object('status','applied','op_id',op,'id',op,'seq',prior.committed_seq::text);
 end if;

 if prereq is not null then
   select * into prior from private.receipts where property_id=p and id=prereq;
   if not found or prior.kind<>'lots' or prior.result_ref<>dest then
     raise exception 'dependency' using errcode='40001';
   elsif prior.outcome<>'applied' then problem:='dependency'; end if;
 end if;
 if problem is null then
   if dest is not null and not exists(select from core.lots l where l.property_id=p and l.id=dest
      and l.version=(d->>'to_version')::bigint and l.closed_at is null and l.opened_at<=stamp)
     then problem:='group_destination';
   elsif exists(
     select from jsonb_to_recordset(members) as m(animal_id uuid,base_version bigint,from_lot_id uuid)
       left join core.animals a on a.property_id=p and a.id=m.animal_id
       left join core.lot_memberships lm on lm.property_id=p and lm.animal_id=m.animal_id and upper_inf(lm.valid_period)
       left join core.lots l on l.property_id=p and l.id=m.from_lot_id
     where a.current_status is distinct from 'active' or a.version is distinct from m.base_version
       or lm.lot_id is distinct from m.from_lot_id
       or (m.from_lot_id is not null and (l.id is null or l.closed_at is not null))
   ) then problem:='group_member';
   elsif exists(
     select from core.lot_memberships lm where lm.property_id=p and upper_inf(lm.valid_period)
      and lm.lot_id in (select f::uuid from jsonb_array_elements_text(full_lots) f)
      and lm.animal_id not in (select (m->>'animal_id')::uuid from jsonb_array_elements(members) m)
   ) then problem:='group_roster';
   elsif exists(
     select from jsonb_to_recordset(members) as m(animal_id uuid)
     join core.animals a on a.property_id=p and a.id=m.animal_id
     left join lateral (select r.entered_on from core.animal_records r where r.property_id=p
        and r.animal_id=m.animal_id order by r.version desc limit 1) r on true
     where greatest(a.born_on,r.entered_on)>(stamp at time zone 'UTC')::date
        or exists(select from core.movements mv join core.events e on (e.property_id,e.id)=(mv.property_id,mv.event_id)
          where mv.property_id=p and mv.animal_id=m.animal_id and e.occurred_at>=stamp)
   ) or exists(select from core.lot_changes c join core.events e on (e.property_id,e.id)=(c.property_id,c.event_id)
       where c.property_id=p and c.lot_id=dest and c.action='reopen' and e.occurred_at>stamp)
     then problem:='group_time';
   elsif (select count(*) from core.movements where property_id=p)+n>10000 then problem:='group_limit';
   end if;
 end if;

 if problem is null then
   begin
     update core.animals a set version=a.version+1
       from jsonb_to_recordset(members) as m(animal_id uuid,base_version bigint)
       where a.property_id=p and a.id=m.animal_id and a.version=m.base_version and a.current_status='active';
     get diagnostics affected=row_count;
     if affected<>n then raise exception 'version' using errcode='23514'; end if;
     update private.sync_heads set committed_seq=committed_seq+1 where property_id=p returning committed_seq into strict seq;
     insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref,committed_seq)
       values(p,op,uid,who.device,fingerprint,'group_move','applied',op,seq);
     insert into core.events(property_id,id,kind,actor_id,operation_id,occurred_at,group_size,group_notes)
       values(p,op,'movements',uid,op,stamp,n,d->>'notes');
     insert into core.event_animals(property_id,event_id,animal_id)
       select p,op,(m->>'animal_id')::uuid from jsonb_array_elements(members) m;
     insert into core.movements(property_id,event_id,animal_id,from_lot_id,to_lot_id,reason)
       select p,op,m.animal_id,m.from_lot_id,dest,d->>'reason'
       from jsonb_to_recordset(members) as m(animal_id uuid,from_lot_id uuid);
     update core.lot_memberships lm set valid_period=tstzrange(lower(lm.valid_period),stamp,'[)'),end_event_id=op
       from jsonb_to_recordset(members) as m(animal_id uuid,from_lot_id uuid)
       where lm.property_id=p and lm.animal_id=m.animal_id and lm.lot_id=m.from_lot_id and upper_inf(lm.valid_period);
     get diagnostics affected=row_count;
     if affected<>(select count(*) from jsonb_array_elements(members) m where m->>'from_lot_id' is not null)
       then raise exception 'origin' using errcode='23514'; end if;
     if dest is not null then
       insert into core.lot_memberships(property_id,animal_id,lot_id,valid_period,start_event_id)
         select p,(m->>'animal_id')::uuid,dest,tstzrange(stamp,null,'[)'),op from jsonb_array_elements(members) m;
     end if;
     insert into private.audit_log(property_id,actor_id,operation_id,action,entity_id,changes)
       values(p,uid,op,'group_move',op,jsonb_build_object('device',who.device,'group',d,'occurred_at',stamp));
     return jsonb_build_object('status','applied','op_id',op,'seq',seq::text,'id',op);
   exception when integrity_constraint_violation or data_exception then problem:='integrity';
   end;
 end if;
 -- O subbloco acima reverte inclusive versões, sequência e recibo em caso de falha.
 insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref)
    values(p,op,uid,who.device,fingerprint,'group_move','conflict',op);
 insert into private.sync_conflicts(property_id,operation_id,reason) values(p,op,problem);
 insert into private.review_items(property_id,operation_id,actor_id,device_id,access_revision,command,reason,blocked_by)
    values(p,op,uid,who.device,who.revision,cmd,problem,case when problem='dependency' then prereq end);
 return jsonb_build_object('status','conflict','op_id',op,'id',op,'reason',problem);
end $$;
alter function private.move_group(jsonb) owner to vda_writer;
revoke execute on function private.move_group(jsonb) from public,anon,authenticated;

create function api.herd_with_groups(p uuid,revision text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; owner_access boolean;
begin
 result:=api.herd_with_lots(p,revision);
 if not (private.can(p,'lots','read') and private.can(p,'lots','offline')
  and private.can(p,'movements','read') and private.can(p,'movements','offline')) then return result; end if;
 select is_owner into owner_access from private.scope(p);
 return result || jsonb_build_object('groups',coalesce((
   select jsonb_agg(jsonb_build_object('id',e.id,'actor_id',case when owner_access or e.actor_id=auth.uid()
    then e.actor_id end,'recorded_at',e.recorded_at,'size',e.group_size,'notes',e.group_notes)
    order by e.recorded_at,e.id)
   from core.events e where e.property_id=p and e.kind='movements' and e.group_size is not null),'[]'::jsonb));
end $$;
alter function api.herd_with_groups(uuid,text) owner to vda_writer;
revoke execute on function api.herd_with_groups(uuid,text) from public,anon;
grant execute on function api.herd_with_groups(uuid,text) to authenticated;
revoke create on schema private,api from vda_writer;

create or replace function api.push_field(cmd jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=(cmd->>'property_id')::uuid; k text:=cmd->>'kind';
begin
 if k='group_move' then return private.move_group(cmd); end if;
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
