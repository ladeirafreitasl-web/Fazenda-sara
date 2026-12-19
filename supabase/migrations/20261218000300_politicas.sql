-- O verificador tem políticas de leitura próprias para não recursar nas políticas do usuário.
grant create on schema private,api to vda_acl, vda_writer;
grant select on core.properties,core.profiles,core.permissions,core.memberships,core.member_grants,
  private.devices,private.device_access,private.sync_heads to vda_acl;
grant select(id,user_id,device_id,issued_at,expires_at,revoked_at,assurance) on private.app_sessions to vda_acl;
do $$
declare t regclass;
begin
  foreach t in array array['core.properties','core.profiles','core.memberships','core.permissions',
    'core.member_grants','private.devices','private.device_access','private.sync_heads','private.app_sessions']::regclass[]
  loop
    execute format('create policy verify on %s for select to vda_acl using (true)',t);
  end loop;
end $$;
alter function private.check_owner() owner to vda_acl;

-- Identidade da sessão vem do JWT validado pelo PostgREST. Só o servidor registra sessões.
create function private.scope(p uuid)
returns table(member uuid, device uuid, revision text, is_owner boolean, can_manage boolean, until_at timestamptz)
language sql stable security definer set search_path='' as $$
  select m.id, d.id, concat_ws('.',h.scope_revision,m.access_revision,a.scope_revision),
         f.owner_id=u.id,
         f.owner_id=u.id and s.assurance='aal2' and auth.jwt()->>'aal'='aal2'
           and s.issued_at > statement_timestamp()-interval '10 minutes',
         a.valid_until
  from core.properties f
    join private.sync_heads h on h.property_id=f.id
    join core.memberships m on m.property_id=f.id
    join core.profiles u on u.id=m.user_id
    join private.app_sessions s on s.user_id=u.id
    join private.devices d on d.id=s.device_id and d.user_id=u.id
    join private.device_access a on a.property_id=f.id and a.device_id=d.id and a.member_id=m.id
  where f.id=p and f.active and m.active and u.active and u.id=auth.uid()
    and s.id::text=auth.jwt()->>'session_id' and s.revoked_at is null and s.expires_at>statement_timestamp()
    and d.revoked_at is null and a.revoked_at is null and a.valid_until>statement_timestamp()
$$;
alter function private.scope(uuid) owner to vda_acl;

create function private.can(p uuid,r text,a text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from private.scope(p) s join core.permissions k on k.resource=r and k.action=a
    where s.is_owner or exists(select from core.member_grants g where g.property_id=p and g.member_id=s.member
      and g.permission_id=k.id and g.revoked_at is null))
$$;
alter function private.can(uuid,text,text) owner to vda_acl;
create function private.manage(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from private.scope(p) where can_manage)
$$;
alter function private.manage(uuid) owner to vda_acl;

-- Registro e controle da sessão por conexão exclusiva do servidor, sem privilégios de domínio.
grant select on private.login_directory to vda_gateway;
grant select,insert,update(hits) on private.rate_windows to vda_gateway;
grant select,insert,update(revoked_at,encrypted_tokens) on private.app_sessions to vda_gateway;
grant select on private.devices to vda_gateway;
create policy directory_lookup on private.login_directory for select to vda_gateway using(active);
create policy device_lookup on private.devices for select to vda_gateway using(revoked_at is null);
create policy throttle on private.rate_windows to vda_gateway using(true) with check(true);
create policy session_store on private.app_sessions to vda_gateway using(true) with check(true);

-- Sem DML direto de authenticated. As funções de comando executam como vda_writer sob RLS.
grant usage on schema core,private to authenticated;
grant select on core.animals,core.animal_ids,core.lots,core.movements,core.weights,core.lot_memberships to authenticated;
grant select on core.events,core.event_animals,core.animals,core.animal_ids,core.weights,core.lots,core.movements,core.lot_memberships to vda_writer;
grant insert on core.animals,core.animal_ids,core.lots,core.weights,core.movements,core.lot_memberships,
  private.animal_registry,core.events,core.event_animals,private.audit_log,private.receipts,private.sync_conflicts to vda_writer;
grant update(version) on core.animals to vda_writer;
grant update(valid_period,end_event_id) on core.lot_memberships to vda_writer;
grant update(valid_period) on core.animal_ids to vda_writer;
grant select on private.receipts,private.sync_heads to vda_writer;
grant update(committed_seq) on private.sync_heads to vda_writer;

do $$
declare t text; r text; deps text;
begin
  for t,r in values ('animals','animals'),('animal_ids','identifications'),('weights','weights'),
     ('lots','lots'),('movements','movements'),('lot_memberships','movements')
  loop
    deps := case when r='lots' then 'true' else 'private.can(property_id,''animals'',''read'')' end;
    if r='movements' then deps := deps || ' and private.can(property_id,''lots'',''read'')'; end if;
    execute format('create policy consult on core.%I for select to authenticated,vda_writer
      using (%s and private.can(property_id,%L,''read''))', t,deps,r);
    execute format('create policy append_record on core.%I for insert to vda_writer
      with check (%s and private.can(property_id,%L,''create''))',t,deps,r);
  end loop;
end $$;
create policy advance_version on core.animals for update to vda_writer
 using(private.can(property_id,'animals','read'))
 with check(private.can(property_id,'animals','read'));
create policy close_period on core.lot_memberships for update to vda_writer
 using(private.can(property_id,'movements','create') and upper_inf(valid_period))
 with check(private.can(property_id,'movements','create') and not upper_inf(valid_period));
create policy close_tag on core.animal_ids for update to vda_writer
 using(private.can(property_id,'identifications','create') and upper_inf(valid_period))
 with check(private.can(property_id,'identifications','create') and not upper_inf(valid_period));
create policy registry_insert on private.animal_registry for insert to vda_writer
 with check(auth.uid() is not null);
create policy event_read on core.events for select to vda_writer
 using(private.can(property_id,kind,'read'));
create policy event_create on core.events for insert to vda_writer
 with check(actor_id=auth.uid() and private.can(property_id,kind,'create'));
create policy targets on core.event_animals for insert to vda_writer
 with check(private.can(property_id,'animals','read') and exists(
  select from core.events e where e.property_id=event_animals.property_id and e.id=event_id and e.actor_id=auth.uid()));
create policy target_read on core.event_animals for select to vda_writer using(private.can(property_id,'animals','read'));
create policy audit_insert on private.audit_log for insert to vda_writer
 with check(actor_id=auth.uid() and exists(select from private.scope(property_id)));
create policy receipt_read on private.receipts for select to vda_writer using(
 actor_id=auth.uid() and exists(select from private.scope(property_id) where device=device_id));
create policy receipt_insert on private.receipts for insert to vda_writer with check(
 actor_id=auth.uid() and exists(select from private.scope(property_id) where device=device_id));
create policy conflict_insert on private.sync_conflicts for insert to vda_writer
 with check(exists(select from private.scope(property_id)));
create policy serialize on private.sync_heads to vda_writer
 using(exists(select from private.scope(property_id))) with check(exists(select from private.scope(property_id)));

create function api.access_scope(p uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('property_id',p,'actor_id',auth.uid(),'device_id',s.device,'access_revision',s.revision,
   'valid_until',floor(extract(epoch from s.until_at)), 'owner',s.is_owner,
   'permissions',coalesce((select jsonb_agg(k.resource||'.'||k.action order by k.resource,k.action)
    from core.permissions k where private.can(p,k.resource,k.action)),'[]'::jsonb))
 from private.scope(p) s
$$;
alter function api.access_scope(uuid) owner to vda_acl;
create function api.my_properties() returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
  select f.id,f.name from core.properties f where exists(select from private.scope(f.id)) order by f.name
$$;
alter function api.my_properties() owner to vda_acl;
revoke execute on all functions in schema private,api from public,anon,authenticated;
grant execute on function private.can(uuid,text,text) to authenticated,vda_writer;
grant execute on function private.scope(uuid), private.manage(uuid) to vda_writer;
grant execute on function api.my_properties(),api.access_scope(uuid) to authenticated;
revoke create on schema private,api from vda_acl,vda_writer;
