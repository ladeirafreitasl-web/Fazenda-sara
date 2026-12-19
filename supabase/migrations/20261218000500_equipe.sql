-- Nesta fatia o provisionamento do convite e do aparelho é assistido por operador.
-- A titular decide todas as concessões. Não há rota de criação de conta pública.
grant create on schema api to vda_acl,vda_writer;
grant select on core.permissions,core.memberships,core.member_grants to vda_writer;
grant update(active,ended_at,access_revision) on core.memberships to vda_writer;
grant update(revoked_at) on core.member_grants to vda_writer;
grant insert on core.member_grants to vda_writer;
create policy catalog on core.permissions for select to vda_writer using(true);
create policy team_read on core.memberships for select to vda_writer using(private.manage(property_id));
create policy team_update on core.memberships for update to vda_writer
  using(private.manage(property_id) and user_id<>auth.uid())
  with check(private.manage(property_id) and user_id<>auth.uid());
create policy grant_read on core.member_grants for select to vda_writer using(private.manage(property_id));
create policy grant_end on core.member_grants for update to vda_writer
  using(private.manage(property_id) and revoked_at is null)
  with check(private.manage(property_id) and revoked_at is not null);
create policy grant_new on core.member_grants for insert to vda_writer
  with check(private.manage(property_id) and granted_by=auth.uid());

create function api.team(p uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.manage(p) then raise exception 'denied' using errcode='42501'; end if;
  return jsonb_build_object(
   'catalog',(select jsonb_agg(resource||'.'||action order by resource,action) from core.permissions),
   'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',u.display_name,
     'revision',m.access_revision::text,'active',m.active,'permissions',
     coalesce((select jsonb_agg(k.resource||'.'||k.action order by k.resource,k.action)
      from core.member_grants g join core.permissions k on g.permission_id=k.id
      where g.property_id=p and g.member_id=m.id and g.revoked_at is null),'[]'::jsonb)))
    from core.memberships m join core.profiles u on u.id=m.user_id
    where m.property_id=p and m.user_id<>auth.uid()),'[]'::jsonb));
end $$;
alter function api.team(uuid) owner to vda_acl;
create function api.set_member(p uuid, member uuid, revision text, enabled boolean, capabilities text[])
returns text language plpgsql security definer set search_path='' as $$
declare updated text;
begin
  perform 1 from private.sync_heads where property_id=p for update;
  if not private.manage(p) then raise exception 'denied' using errcode='42501'; end if;
  if enabled is null or capabilities is null or cardinality(capabilities)>20
    or (not enabled and cardinality(capabilities)>0)
    or cardinality(capabilities)<>(select count(*) from core.permissions where resource||'.'||action=any(capabilities)) then
    raise exception 'invalid_capabilities' using errcode='22023';
  end if;
  update core.memberships set active=enabled,ended_at=case when enabled then null else clock_timestamp() end,
    access_revision=access_revision+1
    where property_id=p and id=member and access_revision::text=revision and user_id<>auth.uid()
    returning access_revision::text into updated;
  if not found then raise exception 'revision' using errcode='40001'; end if;
  update core.member_grants set revoked_at=clock_timestamp()
   where property_id=p and member_id=member and revoked_at is null;
  insert into core.member_grants(property_id,member_id,permission_id,granted_by)
   select p,member,id,auth.uid() from core.permissions where resource||'.'||action=any(capabilities);
  insert into private.audit_log(property_id,actor_id,action,entity_id,changes)
    values(p,auth.uid(),'member_access',member,
      jsonb_build_object('active',enabled,'permissions',capabilities,'revision',updated));
  return updated;
end $$;
alter function api.set_member(uuid,uuid,text,boolean,text[]) owner to vda_writer;
revoke execute on function api.team(uuid),api.set_member(uuid,uuid,text,boolean,text[]) from public,anon;
grant execute on function api.team(uuid),api.set_member(uuid,uuid,text,boolean,text[]) to authenticated;
revoke create on schema api from vda_acl,vda_writer;
