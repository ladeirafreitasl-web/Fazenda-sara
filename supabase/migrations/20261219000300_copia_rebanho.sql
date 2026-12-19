-- Clientes anteriores continuam a usar field_snapshot. O contrato novo preserva os animais encerrados.
grant create on schema api to vda_writer;
create function api.herd_snapshot(p uuid,revision text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; tags boolean; lots boolean; moves boolean;
begin
 result:=api.field_snapshot(p,revision);
 tags:=private.can(p,'identifications','offline') and private.can(p,'identifications','read');
 lots:=private.can(p,'lots','offline') and private.can(p,'lots','read');
 moves:=lots and private.can(p,'movements','offline') and private.can(p,'movements','read');
 select result || jsonb_build_object(
   'animals',coalesce((select jsonb_agg(to_jsonb(a)) from (
     select id,sex,born_on,version::text,current_status as status from core.animals where property_id=p order by id limit 2001
    ) a),'[]'),
   'records',coalesce((select jsonb_agg(to_jsonb(r)) from (
     select a.animal_id,a.version::text,a.action,a.sex,a.born_on,a.entered_on,a.exit_on,a.reason,a.breed,a.category,
       a.phase,a.origin,a.sire,a.dam,e.operation_id as op_id,e.occurred_at as at
     from core.animal_records a join core.events e on (a.property_id,a.event_id)=(e.property_id,e.id)
     where a.property_id=p order by a.animal_id,a.version limit 10001
   ) r),'[]'),
   'tags',case when tags then coalesce((select jsonb_agg(to_jsonb(i)) from (
      select animal_id,kind,value_normalized as value,lower(valid_period) as since,upper(valid_period) as until
      from core.animal_ids where property_id=p order by lower(valid_period) limit 10001
    ) i),'[]') else '[]'::jsonb end,
   'lots',case when lots then coalesce((select jsonb_agg(to_jsonb(l)) from (
      select id,name,code,closed_at is null as active from core.lots where property_id=p order by code limit 2001
   ) l),'[]') else '[]'::jsonb end,
   'moves',case when moves then coalesce((select jsonb_agg(to_jsonb(m)) from (
      select a.animal_id,a.from_lot_id,a.to_lot_id,a.reason,e.occurred_at as at,a.event_id as id
      from core.movements a join core.events e on (a.property_id,a.event_id)=(e.property_id,e.id)
      where a.property_id=p order by e.occurred_at limit 10001
   ) m),'[]') else '[]'::jsonb end
 ) into result;
 if jsonb_array_length(result->'animals')>2000 or jsonb_array_length(result->'lots')>2000
   or jsonb_array_length(result->'records')>10000 or jsonb_array_length(result->'tags')>10000
   or jsonb_array_length(result->'moves')>10000 then raise exception 'snapshot_limit' using errcode='54000'; end if;
 return result;
end $$;
alter function api.herd_snapshot(uuid,text) owner to vda_writer;
grant usage on schema api to vda_writer;
revoke execute on function api.herd_snapshot(uuid,text) from public,anon;
grant execute on function api.herd_snapshot(uuid,text) to authenticated;
-- A fila exige autorização para conservar lotes e movimentações no aparelho.
-- A função interna preserva os comandos e recibos originalmente definidos na fundação.
create function api.push_field(cmd jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=(cmd->>'property_id')::uuid; k text:=cmd->>'kind';
begin
 if k in ('register','edit','exit') then return api.record_animal(cmd); end if;
 if k in ('lots','movements') then
  perform 1 from private.sync_heads where property_id=p for update;
  if not private.can(p,'animals','read') or not private.can(p,'animals','offline')
    or not private.can(p,'lots','offline') or not private.can(p,k,'offline')
    then raise exception 'denied' using errcode='42501'; end if;
 elsif k not in ('animals','weights') then
  raise exception 'invalid_kind' using errcode='22023';
 end if;
 return api.push_command(cmd);
end $$;
alter function api.push_field(jsonb) owner to vda_writer;
revoke execute on function api.push_field(jsonb) from public,anon;
grant execute on function api.push_field(jsonb) to authenticated;
revoke create on schema api from vda_writer;
