-- A titular e o vínculo são da fundação. A configuração não transfere titularidade.
create table core.farm_settings(
 property_id uuid primary key references core.properties,
 version bigint not null check(version>0),
 detail jsonb not null check(jsonb_typeof(detail)='object' and octet_length(detail::text)<=65536),
 updated_at timestamptz not null default clock_timestamp()
);
alter table core.farm_settings enable row level security;
alter table core.farm_settings force row level security;
revoke all on core.farm_settings from public,anon,authenticated;
grant create on schema api to vda_acl,vda_writer;
grant select on core.farm_settings to vda_acl,vda_writer;
grant insert,update on core.farm_settings to vda_writer;
grant select on core.properties to vda_writer;
grant update(name) on core.properties to vda_writer;
create policy farm_lookup on core.farm_settings for select to vda_acl using(true);
create policy manage_settings on core.farm_settings to vda_writer
 using(private.manage(property_id)) with check(private.manage(property_id));
create policy view_property on core.properties for select to vda_writer using(private.manage(id));
create policy edit_property on core.properties for update to vda_writer using(private.manage(id)) with check(private.manage(id));

create function api.farm(p uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from private.scope(p) where is_owner) then raise exception 'denied' using errcode='42501'; end if;
 return (select jsonb_build_object('name',f.name,'owner',u.display_name,'version',coalesce(s.version,0)::text,
   'detail',s.detail) from core.properties f join core.profiles u on u.id=f.owner_id
   left join core.farm_settings s on s.property_id=f.id where f.id=p);
end $$;
alter function api.farm(uuid) owner to vda_acl;

create function api.save_farm(p uuid, expected text, farm_name text, detail jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare
 rev bigint; item jsonb; k text; previous jsonb;
 keys text[]:=array['managers','location','area','productive','production','capacity','notes','units','documents'];
begin
 perform 1 from private.sync_heads where property_id=p for update;
 if not private.manage(p) then raise exception 'denied' using errcode='42501'; end if;
 select s.version,s.detail into rev,previous from core.farm_settings s where s.property_id=p;
 rev:=coalesce(rev,0);
 if expected is distinct from rev::text then raise exception 'revision' using errcode='40001'; end if;
 if farm_name is null or length(trim(farm_name)) not between 1 and 160 or detail is null
   or jsonb_typeof(detail)<>'object' or not (detail ?& keys) or detail-keys<>'{}'
   or octet_length(detail::text)>65536 or jsonb_typeof(detail->'units')<>'array'
   or jsonb_typeof(detail->'documents')<>'array' or jsonb_array_length(detail->'units')>150
   or jsonb_array_length(detail->'documents')>60
   then raise exception 'invalid_settings' using errcode='22023'; end if;
 foreach k in array array['managers','location','production','notes'] loop
  if jsonb_typeof(detail->k)<>'string' or length(detail->>k)>2000 then raise exception 'text' using errcode='22023'; end if;
 end loop;
 foreach k in array array['area','productive','capacity'] loop
  if jsonb_typeof(detail->k)<>'string' or (detail->>k<>'' and detail->>k !~ '^[0-9]{1,9}([.][0-9]{1,3})?$')
    then raise exception 'number' using errcode='22023'; end if;
 end loop;
 if nullif(detail->>'productive','')::numeric>nullif(detail->>'area','')::numeric
   or nullif(detail->>'area','')::numeric=0 then raise exception 'area' using errcode='22023'; end if;
 for item in select value from jsonb_array_elements(detail->'units') loop
   if not coalesce(item ?& array['kind','name','area','capacity'] and item-array['kind','name','area','capacity']='{}'
    and not exists(select from jsonb_each(item) where jsonb_typeof(value)<>'string')
    and item->>'kind' in ('Divisão','Pasto','Piquete','Curral','Instalação')
    and length(trim(item->>'name')) between 1 and 100
    and item->>'area' ~ '^([0-9]{1,9}([.][0-9]{1,3})?)?$'
    and item->>'capacity' ~ '^([0-9]{1,9}([.][0-9]{1,3})?)?$',false)
   then raise exception 'unit' using errcode='22023'; end if;
 end loop;
 if exists(select from jsonb_array_elements(detail->'documents')
    where jsonb_typeof(value)<>'string' or length(trim(value#>>'{}')) not between 1 and 200)
 then raise exception 'document' using errcode='22023'; end if;
 insert into private.audit_log(property_id,actor_id,action,entity_id,changes)
 select p,auth.uid(),'farm',p,jsonb_build_object('prior_name',name,'before',previous,'version',(rev+1)::text)
 from core.properties where id=p;
 update core.properties set name=trim(farm_name) where id=p;
 insert into core.farm_settings(property_id,version,detail) values(p,rev+1,detail)
 on conflict(property_id) do update set version=excluded.version,detail=excluded.detail,updated_at=clock_timestamp();
 return (rev+1)::text;
end $$;
alter function api.save_farm(uuid,text,text,jsonb) owner to vda_writer;
revoke execute on function api.farm(uuid),api.save_farm(uuid,text,text,jsonb) from public,anon;
grant execute on function api.farm(uuid),api.save_farm(uuid,text,text,jsonb) to authenticated;
revoke create on schema api from vda_acl,vda_writer;
