-- Ampliação atômica do catálogo, mantendo todas as ações anteriores e seus identificadores.
alter table core.permissions drop constraint permissions_action_check,
 add constraint permissions_action_check check(action in ('read','create','offline') or
 (resource='animals' and action in ('edit','exit')));
insert into core.permissions(resource,action) values ('animals','edit'),('animals','exit'),
 ('identifications','offline'),('lots','offline'),('movements','offline');

-- Histórico imutável. A maior versão é a projeção vigente de origem, fase e filiação.
create table core.animal_records(
 property_id uuid not null references core.properties,
 animal_id uuid not null, version bigint not null check(version>0), event_id uuid not null,
 action text not null check(action in ('register','edit','exit')),
 sex text not null check(sex in ('F','M')),born_on date,
 entered_on date not null,exit_on date,reason text,breed text,category text,
 phase text check(phase in ('Cria','Recria','Engorda')), origin text,
 sire uuid,dam uuid,
 primary key(property_id,animal_id,version),
 foreign key(property_id,event_id,animal_id) references core.event_animals,
 foreign key(property_id,sire) references core.animals(property_id,id),
 foreign key(property_id,dam) references core.animals(property_id,id),
 check(sire<>animal_id and dam<>animal_id and sire<>dam),
 check(isfinite(entered_on) and (born_on is null or (isfinite(born_on) and born_on<=entered_on))),
 check((action='exit')=(exit_on is not null) and isfinite(exit_on) and exit_on>=entered_on),
 check(action<>'exit' or (reason is not null and length(trim(reason)) between 1 and 120)),
 check(length(trim(breed)) between 1 and 80 and length(trim(category)) between 1 and 80
       and length(trim(origin)) between 1 and 120)
);
create index sire_lookup on core.animal_records(property_id,sire);
create index dam_lookup on core.animal_records(property_id,dam);
create index record_event on core.animal_records(property_id,event_id);
alter table core.animal_records enable row level security;
alter table core.animal_records force row level security;
revoke all on core.animal_records from public,anon,authenticated;
grant create on schema api,private to vda_writer;
grant select,insert on core.animal_records to vda_writer;
grant update(sex,born_on,current_status) on core.animals to vda_writer;
create policy records_read on core.animal_records for select to vda_writer using(private.can(property_id,'animals','read'));
create policy records_add on core.animal_records for insert to vda_writer with check(
 private.can(property_id,'animals',case action when 'register' then 'create' else action end));
create policy animal_event on core.events for insert to vda_writer with check(kind='animals' and actor_id=auth.uid()
 and (private.can(property_id,'animals','edit') or private.can(property_id,'animals','exit')));

-- A baixa fecha a vigência sem revelar identificações a quem não tem leitura.
-- Essas políticas são exclusivas do executor NOLOGIN, após o encerramento da ficha.
create policy retired_ids on core.animal_ids for select to vda_writer
 using(private.can(property_id,'animals','exit') and exists(
   select from core.animals a where a.property_id=animal_ids.property_id and a.id=animal_ids.animal_id and a.current_status='closed'));
create policy end_retired_ids on core.animal_ids for update to vda_writer
 using(upper_inf(valid_period) and private.can(property_id,'animals','exit') and exists(
   select from core.animals a where a.property_id=animal_ids.property_id and a.id=animal_ids.animal_id and a.current_status='closed'))
 with check(not upper_inf(valid_period) and private.can(property_id,'animals','exit') and exists(
   select from core.animals a where a.property_id=animal_ids.property_id and a.id=animal_ids.animal_id and a.current_status='closed'));

-- Para impedir saída com lote aberto ou data anterior ao último fato, mesmo sem acesso às pesagens.
grant select on core.events,core.event_animals,core.lot_memberships,core.animal_records,core.animals to vda_acl;
do $$
declare t regclass;
begin
 foreach t in array array['core.events','core.event_animals','core.animals','core.animal_records','core.lot_memberships']::regclass[]
 loop execute format('create policy internal_check on %s for select to vda_acl using(true)',t); end loop;
end $$;
grant create on schema private to vda_acl;
create function private.valid_record(p uuid,ref uuid,birth date,gender text,father uuid,mother uuid,departure date)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from private.scope(p)) then return false; end if;
 if departure is not null and (exists(select from core.lot_memberships where property_id=p and animal_id=ref and upper_inf(valid_period))
   or exists(select from core.event_animals a join core.events e on e.id=a.event_id and e.property_id=p
     where a.property_id=p and a.animal_id=ref and e.kind in ('weights','movements')
      and (e.occurred_at at time zone 'UTC')::date>departure)) then return false; end if;
 if father is not null and not exists(select from core.animals where property_id=p and id=father and sex='M'
    and (birth is null or born_on is null or born_on<birth)) then return false; end if;
 if mother is not null and not exists(select from core.animals where property_id=p and id=mother and sex='F'
    and (birth is null or born_on is null or born_on<birth)) then return false; end if;
 if exists(select from core.event_animals a join core.events e on e.id=a.event_id and e.property_id=p
    where a.property_id=p and a.animal_id=ref and (e.occurred_at at time zone 'UTC')::date<birth) then return false; end if;
 return not exists(
  with recursive current_rows as materialized (
    select distinct on (animal_id) animal_id,sire,dam,born_on from core.animal_records
    where property_id=p order by animal_id,version desc
  ), ancestors(id) as (
    select unnest(array[father,mother])
    union
    select unnest(array[r.sire,r.dam]) from ancestors a join current_rows r on r.animal_id=a.id
  )
  select from ancestors where id=ref
  union all select from current_rows where (sire=ref or dam=ref)
    and ((sire=ref and gender<>'M') or (dam=ref and gender<>'F') or born_on<=birth)
 );
end $$;
alter function private.valid_record(uuid,uuid,date,text,uuid,uuid,date) owner to vda_acl;
revoke execute on function private.valid_record(uuid,uuid,date,text,uuid,uuid,date) from public,anon,authenticated;
grant execute on function private.valid_record(uuid,uuid,date,text,uuid,uuid,date) to vda_writer;

create function api.record_animal(cmd jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 p uuid:=(cmd->>'property_id')::uuid; op uuid:=(cmd->>'op_id')::uuid;
 who record; uid uuid:=auth.uid(); d jsonb:=cmd->'data'; ref uuid:=(d->>'id')::uuid;
 k text:=cmd->>'kind'; ev uuid:=gen_random_uuid(); stamp timestamptz:=(cmd->>'occurred_at')::timestamptz;
 expected bigint:=(d->>'base_version')::bigint; actual bigint; next_version bigint;
 prior private.receipts%rowtype; hash bytea:=sha256(convert_to(cmd::text,'UTF8'));
 seq bigint; problem text; tag text:=d->>'tag'; born date:=(d->>'born_on')::date;
 entered date:=(d->>'entered_on')::date; departed date:=(d->>'exit_on')::date;
 keys text[]:=array['id','base_version','sex','born_on','entered_on','exit_on','reason','breed','category','phase','origin','sire','dam','tag'];
begin
 if not coalesce(jsonb_typeof(cmd)='object' and cmd->'schema_version'='1' and k in ('register','edit','exit')
  and cmd ?& array['depends_on','actor_id','access_revision'] and octet_length(cmd::text)<=4096
  and cmd-array['op_id','property_id','actor_id','device_id','access_revision','kind','data','occurred_at','depends_on','schema_version']='{}'
  and p is not null and op::text ~ '^.{14}4.{3}-[89ab]' and ref::text ~ '^.{14}4.{3}-[89ab]'
  and cmd->>'occurred_at' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}[.][0-9]{3}Z$'
  and isfinite(stamp) and stamp<=clock_timestamp()+interval '5 minutes'
  and jsonb_typeof(d)='object' and d ?& keys and d-keys='{}'
  and not exists(select from jsonb_each(d) where jsonb_typeof(value) not in ('string','null'))
  and (k='register')=(expected is null) and (k='exit')=(departed is not null)
  and (k='exit')=(d->>'reason' is not null) and (k<>'exit' or tag is null),false)
  then raise exception 'invalid_command' using errcode='22023'; end if;
 perform 1 from private.sync_heads where property_id=p for update;
 select * into who from private.scope(p);
 if not found or uid::text is distinct from cmd->>'actor_id' or who.device::text is distinct from cmd->>'device_id'
   or who.revision is distinct from cmd->>'access_revision' or not private.can(p,'animals','read')
   or not private.can(p,'animals','offline') or not private.can(p,'animals',case k when 'register' then 'create' else k end)
   or (tag is not null and not(private.can(p,'identifications','create') and private.can(p,'identifications','read')
       and private.can(p,'identifications','offline')))
   then raise exception 'denied' using errcode='42501'; end if;
 select * into prior from private.receipts where property_id=p and id=op;
 if found then
   if prior.digest<>hash then return jsonb_build_object('status','conflict','op_id',op,'reason','reused_id');end if;
   return jsonb_build_object('status',prior.outcome,'op_id',op,'id',ref,'seq',prior.committed_seq::text);
 end if;
 if cmd->>'depends_on' is not null and not exists(select from private.receipts where property_id=p
   and id=(cmd->>'depends_on')::uuid and result_ref is not null and outcome='applied') then problem:='dependency'; end if;
 if k<>'register' then
   select version into actual from core.animals where property_id=p and id=ref and current_status='active' for update;
   if not found or expected<>actual then problem:='version'; end if;
 end if;
 next_version:=coalesce(actual,0)+1;
 if problem is null then
 begin
  if entered>(stamp at time zone 'UTC')::date or departed>(stamp at time zone 'UTC')::date
    or not private.valid_record(p,ref,born,d->>'sex',(d->>'sire')::uuid,(d->>'dam')::uuid,departed)
    then raise exception 'invalid_record' using errcode='23514'; end if;
  -- Uma baixa não pode editar a ficha por efeito colateral.
  if k='exit' and not exists(
    select from core.animals a left join lateral(select * from core.animal_records
      where property_id=p and animal_id=ref order by version desc limit 1) r on true
     where a.property_id=p and a.id=ref and a.sex=d->>'sex' and a.born_on is not distinct from born
     and row(r.breed,r.category,r.phase,r.origin,r.sire,r.dam) is not distinct from
         row(d->>'breed',d->>'category',d->>'phase',d->>'origin',(d->>'sire')::uuid,(d->>'dam')::uuid)
     and r.entered_on=entered)
   then raise exception 'record_required' using errcode='23514'; end if;
  update private.sync_heads set committed_seq=committed_seq+1 where property_id=p returning committed_seq into seq;
  insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref,committed_seq)
   values(p,op,uid,who.device,hash,k,'applied',ref,seq);
  insert into core.events(property_id,id,kind,actor_id,operation_id,occurred_at) values(p,ev,'animals',uid,op,stamp);
  if k='register' then
    insert into private.animal_registry(id) values(ref);
    insert into core.animals(property_id,id,sex,born_on,created_by) values(p,ref,d->>'sex',born,uid);
  else
    update core.animals set version=next_version,sex=d->>'sex',born_on=born,
      current_status=case k when 'exit' then 'closed' else 'active' end
      where property_id=p and id=ref and version=actual and current_status='active';
    if not found then raise exception 'version' using errcode='23514'; end if;
  end if;
  insert into core.event_animals values(p,ev,ref);
  insert into core.animal_records values(p,ref,next_version,ev,k,d->>'sex',born,entered,departed,d->>'reason',
   d->>'breed',d->>'category',d->>'phase',d->>'origin',(d->>'sire')::uuid,(d->>'dam')::uuid);
  if k='exit' then
    update core.animal_ids set valid_period=tstzrange(lower(valid_period),stamp,'[)')
      where property_id=p and animal_id=ref and upper_inf(valid_period);
  elsif tag is not null then
    update core.animal_ids set valid_period=tstzrange(lower(valid_period),stamp,'[)')
      where property_id=p and animal_id=ref and kind='ear_tag' and upper_inf(valid_period);
    insert into core.animal_ids(property_id,animal_id,kind,value_normalized,valid_period,event_id)
      values(p,ref,'ear_tag',tag,tstzrange(stamp,null,'[)'),ev);
  end if;
  insert into private.audit_log(property_id,actor_id,operation_id,action,entity_id,changes)
   values(p,uid,op,k,ref,jsonb_build_object('event_id',ev,'version',next_version));
  return jsonb_build_object('status','applied','op_id',op,'seq',seq::text,'id',ref);
 exception when integrity_constraint_violation or data_exception then problem:='integrity';
 end;
 end if;
 insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref)
   values(p,op,uid,who.device,hash,k,'conflict',ref) on conflict(property_id,id) do nothing;
 if found then
  insert into private.sync_conflicts(property_id,operation_id,reason,expected_version,actual_version)
    values(p,op,problem,expected,actual);
 end if;
 return jsonb_build_object('status','conflict','op_id',op,'id',ref,'reason',problem);
end $$;
alter function api.record_animal(jsonb) owner to vda_writer;
revoke execute on function api.record_animal(jsonb) from public,anon;
grant execute on function api.record_animal(jsonb) to authenticated;
revoke create on schema api,private from vda_writer;
revoke create on schema private from vda_acl;
