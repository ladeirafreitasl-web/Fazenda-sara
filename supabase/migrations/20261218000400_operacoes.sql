grant create on schema api to vda_writer;

-- Uma transação por intenção. O hash cobre o jsonb recebido, inclusive a versão-base.
create function api.push_command(cmd jsonb) returns jsonb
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
        update core.animal_ids set valid_period=tstzrange(lower(valid_period),moment,'[)')
          where property_id=p and animal_id=animal and kind=d->>'type' and upper_inf(valid_period);
        insert into core.animal_ids(property_id,animal_id,kind,value_normalized,valid_period,event_id)
          values(p,animal,d->>'type',d->>'value',tstzrange(moment,null,'[)'),ev);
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
      when unique_violation or exclusion_violation or foreign_key_violation or check_violation then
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
alter function api.push_command(jsonb) owner to vda_writer;

-- Cópia integral limitada, consistente em uma única instrução. Nunca entregar réplica truncada.
create function api.field_snapshot(p uuid, revision text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not exists(select from private.scope(p) s where s.revision=field_snapshot.revision)
     or not private.can(p,'animals','read') or not private.can(p,'animals','offline') then
    raise exception 'denied' using errcode='42501';
  end if;
  select jsonb_build_object('seq',h.committed_seq::text,'animals',
    coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'sex',a.sex,'born_on',a.born_on,'version',a.version::text))
      from (select * from core.animals where property_id=p and current_status='active' order by id limit 2001) a),'[]'),
    'weights',case when private.can(p,'weights','offline') then
      coalesce((select jsonb_agg(to_jsonb(t)) from (
       select w.event_id as id,w.animal_id,w.weight_kg::text, e.occurred_at
       from core.weights w join core.events e on (w.property_id,w.event_id)=(e.property_id,e.id)
       where w.property_id=p order by e.occurred_at desc limit 5001) t),'[]') else '[]'::jsonb end)
    into result from private.sync_heads h where h.property_id=p;
  if jsonb_array_length(result->'animals')>2000 or jsonb_array_length(result->'weights')>5000 then
    raise exception 'snapshot_limit' using errcode='54000';
  end if;
  return result;
end $$;
alter function api.field_snapshot(uuid,text) owner to vda_writer;
revoke execute on function api.push_command(jsonb),api.field_snapshot(uuid,text) from public,anon;
grant execute on function api.push_command(jsonb),api.field_snapshot(uuid,text) to authenticated;
revoke create on schema api from vda_writer;
