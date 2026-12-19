-- Isolamento por padrão. Nenhuma conta, propriedade ou credencial inicial.
create schema core;
create schema private;
create schema api;
revoke all on schema core, private, api from public, anon, authenticated;
create role vda_acl nologin noinherit nobypassrls;
create role vda_writer nologin noinherit nobypassrls;
create role vda_gateway nologin noinherit nobypassrls;
grant vda_acl, vda_writer to postgres;
grant usage on schema auth, core, private to vda_acl, vda_writer;
grant usage on schema private to vda_gateway;
grant usage on schema api to authenticated;

create table core.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table core.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  timezone text not null,
  owner_id uuid not null references core.profiles,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index property_owner on core.properties(owner_id);
create table core.memberships (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references core.properties,
  user_id uuid not null references core.profiles,
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  ended_at timestamptz,
  access_revision bigint not null default 1 check(access_revision>0),
  unique(property_id,user_id), unique(property_id,id), unique(property_id,id,user_id),
  check(ended_at is null or (ended_at>=joined_at and not active))
);
create index member_properties on core.memberships(user_id,active,property_id);
alter table core.properties add constraint owner_membership foreign key(id,owner_id)
  references core.memberships(property_id,user_id) deferrable initially deferred;

create table core.permissions (
  id uuid primary key default gen_random_uuid(),
  resource text not null check(resource in ('animals','weights','identifications','lots','movements')),
  action text not null check(action in ('read','create','offline')),
  unique(resource,action)
);
-- Catálogo de capacidades, sem usuários ou concessões.
insert into core.permissions(resource,action)
select r,a from unnest(array['animals','weights','identifications','lots','movements']) r
cross join unnest(array['read','create','offline']) a
where a <> 'offline' or r in ('animals','weights');

create table core.member_grants (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references core.properties,
  member_id uuid not null,
  permission_id uuid not null references core.permissions,
  granted_by uuid not null references core.profiles,
  granted_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  check(revoked_at is null or revoked_at>=granted_at),
  foreign key(property_id,member_id) references core.memberships(property_id,id)
);
create unique index current_grant on core.member_grants(property_id,member_id,permission_id) where revoked_at is null;
create index grants_by_permission on core.member_grants(permission_id,member_id);
create index grants_history on core.member_grants(property_id,member_id,granted_at);
create table private.login_directory (
  user_id uuid primary key references core.profiles,
  code_digest text not null unique check(code_digest ~ '^[0-9a-f]{64}$'),
  alias text not null unique check(alias=lower(alias) and length(alias) between 5 and 254),
  key_version smallint not null default 1 check(key_version=1),
  active boolean not null default true
);
create table private.rate_windows (
  digest text not null, bucket timestamptz not null, hits integer not null check(hits>0),
  primary key(bucket,digest)
);
create table private.devices (
  id uuid primary key, user_id uuid not null references core.profiles,
  registered_at timestamptz not null default clock_timestamp(), revoked_at timestamptz,
  unique(id,user_id)
);
create index user_devices on private.devices(user_id,revoked_at);
create table private.device_access (
  property_id uuid not null references core.properties,
  member_id uuid not null, user_id uuid not null, device_id uuid not null,
  valid_until timestamptz not null, revoked_at timestamptz,
  scope_revision bigint not null default 1 check(scope_revision>0),
  primary key(property_id,device_id),
  foreign key(property_id,member_id,user_id) references core.memberships(property_id,id,user_id),
  foreign key(device_id,user_id) references private.devices(id,user_id)
);
create index device_members on private.device_access(property_id,member_id,revoked_at);
create table private.app_sessions (
  id uuid primary key, user_id uuid not null references core.profiles,
  device_id uuid not null, handle_digest text not null unique,
  encrypted_tokens text, assurance text not null check(assurance in ('aal1','aal2')),
  issued_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
  revoked_at timestamptz,
  foreign key(device_id,user_id) references private.devices(id,user_id),
  check(expires_at>issued_at and expires_at<=issued_at + interval '1 hour'),
  check((revoked_at is null) = (encrypted_tokens is not null))
);
create index active_sessions on private.app_sessions(user_id,device_id,expires_at) where revoked_at is null;

create table private.sync_heads (
  property_id uuid primary key references core.properties,
  committed_seq bigint not null default 0 check(committed_seq>=0),
  scope_revision bigint not null default 1 check(scope_revision>0)
);
create function private.initialize_property() returns trigger language plpgsql set search_path='' as $$
begin
  if not exists(select from pg_catalog.pg_timezone_names where name=new.timezone) then
    raise exception 'invalid_timezone' using errcode='23514';
  end if;
  insert into private.sync_heads(property_id) values(new.id);
  return new;
end $$;
create trigger initialize_property after insert on core.properties
  for each row execute function private.initialize_property();

-- Mesmo uma operação de manutenção não pode deixar uma fazenda sem titular ativa.
create function private.check_owner() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from core.properties p
    join core.profiles u on u.id=p.owner_id
    join core.memberships m on (m.property_id,m.user_id)=(p.id,p.owner_id)
    where p.active and (not u.active or not m.active)) then
    raise exception 'inactive_owner' using errcode='23514';
  end if;
  return null;
end $$;
create constraint trigger owner_active after insert or update on core.properties
  deferrable initially deferred for each row execute function private.check_owner();
create constraint trigger owner_link after update on core.memberships
  deferrable initially deferred for each row execute function private.check_owner();
create constraint trigger owner_profile after update on core.profiles
  deferrable initially deferred for each row execute function private.check_owner();

do $$
declare t regclass;
begin
  for t in select oid::regclass from pg_class where relnamespace in ('core'::regnamespace,'private'::regnamespace) and relkind='r'
  loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from public, anon, authenticated', t);
  end loop;
end $$;
revoke execute on all functions in schema private from public,anon,authenticated;
