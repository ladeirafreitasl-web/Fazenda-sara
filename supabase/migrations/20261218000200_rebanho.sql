create extension if not exists btree_gist with schema extensions;
set local search_path = pg_catalog, extensions, public;

create table private.receipts (
  property_id uuid not null references core.properties,
  id uuid not null, actor_id uuid not null references core.profiles,
  device_id uuid not null, digest bytea not null,
  kind text not null, outcome text not null check(outcome in ('applied','conflict')),
  result_ref uuid not null, committed_seq bigint,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key(property_id,id),
  foreign key(device_id,actor_id) references private.devices(id,user_id),
  unique(property_id,committed_seq),
  check((outcome='applied')=(committed_seq is not null))
);
create index actor_receipts on private.receipts(actor_id,device_id,recorded_at);
create table private.sync_conflicts (
  property_id uuid not null, operation_id uuid not null, reason text not null,
  expected_version bigint, actual_version bigint, created_at timestamptz not null default now(),
  primary key(property_id,operation_id),
  foreign key(property_id,operation_id) references private.receipts(property_id,id)
);
create table private.audit_log (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references core.properties, actor_id uuid not null references core.profiles,
  operation_id uuid, action text not null, entity_id uuid not null,
  changes jsonb not null default '{}', recorded_at timestamptz not null default clock_timestamp(),
  foreign key(property_id,operation_id) references private.receipts(property_id,id)
);
create index audit_history on private.audit_log(property_id,entity_id,recorded_at);
create index audit_operation on private.audit_log(property_id,operation_id);
create table private.animal_registry (
  id uuid primary key,
  permanent_code uuid generated always as (id) stored unique,
  registered_at timestamptz not null default now()
);
create table core.animals (
  property_id uuid not null references core.properties, id uuid not null references private.animal_registry,
  sex text not null check(sex in ('F','M')), born_on date,
  current_status text not null default 'active' check(current_status in ('active','closed')),
  version bigint not null default 1 check(version>0),
  created_by uuid not null references core.profiles, created_at timestamptz not null default now(),
  primary key(property_id,id),
  check(born_on is null or isfinite(born_on))
);
create unique index one_custody on core.animals(id) where current_status='active';
create index herd_filter on core.animals(property_id,current_status,sex,born_on);
create table core.events (
  property_id uuid not null references core.properties, id uuid primary key,
  kind text not null check(kind in ('animals','weights','lots','identifications','movements')),
  actor_id uuid not null references core.profiles, operation_id uuid not null,
  occurred_at timestamptz not null check(isfinite(occurred_at)),
  recorded_at timestamptz not null default clock_timestamp(),
  unique(property_id,id), unique(property_id,operation_id),
  foreign key(property_id,operation_id) references private.receipts(property_id,id)
);
create index event_timeline on core.events(property_id,kind,occurred_at desc,id);
create table core.lots (
  property_id uuid not null references core.properties, id uuid primary key, code text not null,
  name text not null, opened_at timestamptz not null, closed_at timestamptz,
  version bigint not null default 1 check(version>0),
  created_by uuid not null references core.profiles, created_at timestamptz not null default now(),
  check(closed_at is null or closed_at>opened_at),
  check(code ~ '^[A-Z0-9_-]{1,32}$' and length(trim(name)) between 1 and 100),
  unique(property_id,id), unique(property_id,code)
);
create table core.event_animals (
  property_id uuid not null, event_id uuid not null, animal_id uuid not null,
  primary key(property_id,event_id,animal_id),
  foreign key(property_id,event_id) references core.events(property_id,id),
  foreign key(property_id,animal_id) references core.animals(property_id,id)
);
create index animal_timeline on core.event_animals(property_id,animal_id,event_id);
create table core.animal_ids (
  property_id uuid not null, id uuid primary key default gen_random_uuid(), animal_id uuid not null,
  kind text not null check(kind in ('ear_tag','chip')),
  value_normalized text not null check(value_normalized ~ '^[A-Z0-9_-]{1,48}$'),
  valid_period tstzrange not null, event_id uuid not null,
  unique(property_id,id),
  foreign key(property_id,event_id,animal_id) references core.event_animals,
  check(lower_inc(valid_period) and not upper_inc(valid_period) and not isempty(valid_period)),
  exclude using gist(property_id with =,kind with =,value_normalized with =,valid_period with &&),
  exclude using gist(property_id with =,animal_id with =,kind with =,valid_period with &&)
);
create index current_identifier on core.animal_ids(property_id,animal_id,kind) where upper_inf(valid_period);
create table core.weights (
  property_id uuid not null, event_id uuid not null, animal_id uuid not null,
  weight_kg numeric(12,3) not null check(weight_kg>0 and weight_kg<'Infinity'::numeric),
  method text not null check(method in ('manual','scale')), source_ref text,
  check(source_ref is null or length(trim(source_ref)) between 1 and 96),
  primary key(property_id,event_id,animal_id),
  foreign key(property_id,event_id,animal_id) references core.event_animals,
  unique(property_id,source_ref)
);
create index weight_history on core.weights(property_id,animal_id,event_id);
create table core.movements (
  property_id uuid not null, event_id uuid not null, animal_id uuid not null,
  from_lot_id uuid, to_lot_id uuid, reason text not null check(length(trim(reason)) between 1 and 240),
  primary key(property_id,event_id,animal_id),
  foreign key(property_id,event_id,animal_id) references core.event_animals,
  foreign key(property_id,from_lot_id) references core.lots(property_id,id),
  foreign key(property_id,to_lot_id) references core.lots(property_id,id),
  check(from_lot_id is distinct from to_lot_id)
);
create index movement_history on core.movements(property_id,animal_id,event_id);
create index movements_from on core.movements(property_id,from_lot_id);
create index movements_to on core.movements(property_id,to_lot_id);
create table core.lot_memberships (
  id uuid primary key default gen_random_uuid(), property_id uuid not null,
  animal_id uuid not null, lot_id uuid not null, valid_period tstzrange not null,
  start_event_id uuid not null, end_event_id uuid,
  unique(property_id,id),
  foreign key(property_id,lot_id) references core.lots(property_id,id),
  foreign key(property_id,start_event_id,animal_id) references core.movements,
  foreign key(property_id,end_event_id,animal_id) references core.movements,
  check(upper_inf(valid_period)=(end_event_id is null)),
  check(lower_inc(valid_period) and not upper_inc(valid_period) and not isempty(valid_period)),
  exclude using gist(property_id with =,animal_id with =,valid_period with &&)
);
create index lot_roster on core.lot_memberships(property_id,lot_id,animal_id) where upper_inf(valid_period);

do $$
declare t regclass;
begin
  for t in select oid::regclass from pg_class where relnamespace in ('core'::regnamespace,'private'::regnamespace) and relkind='r' and not relrowsecurity
  loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from public, anon, authenticated', t);
  end loop;
end $$;
