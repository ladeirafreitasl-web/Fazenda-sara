-- Permitir ao servidor conferir a situação da conta sem ler nomes ou dados da propriedade.
grant usage on schema core to vda_gateway;
grant select(id,active) on core.profiles to vda_gateway;
create policy gateway_active on core.profiles for select to vda_gateway using(active);
alter table private.app_sessions add column last_seen_at timestamptz not null default clock_timestamp();
grant update(last_seen_at) on private.app_sessions to vda_gateway;
-- A mesma restrição vale para uma chamada direta com JWT no PostgREST.
alter policy verify on private.app_sessions using (last_seen_at>statement_timestamp()-interval '15 minutes');
grant select(last_seen_at) on private.app_sessions to vda_acl;
create index session_expiry on private.app_sessions(expires_at) where revoked_at is null;
