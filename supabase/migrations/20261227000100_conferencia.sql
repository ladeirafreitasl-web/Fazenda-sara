-- 09.1-B.2. Propostas e decisões só por acréscimo. Nenhuma escrita zootécnica.
create table private.review_items (
  property_id uuid not null,
  operation_id uuid not null,
  actor_id uuid not null references core.profiles,
  device_id uuid not null,
  access_revision text not null,
  command jsonb not null check(jsonb_typeof(command)='object' and octet_length(command::text)<=4096),
  reason text not null,
  blocked_by uuid,
  submitted_at timestamptz not null default clock_timestamp(),
  primary key(property_id,operation_id),
  foreign key(device_id,actor_id) references private.devices(id,user_id),
  foreign key(property_id,operation_id) references private.sync_conflicts(property_id,operation_id),
  foreign key(property_id,blocked_by) references private.sync_conflicts(property_id,operation_id)
);
create table private.review_decisions (
  property_id uuid not null,
  operation_id uuid not null,
  decided_by uuid not null references core.profiles,
  device_id uuid not null,
  reviewed_seq bigint not null,
  note text not null check(length(btrim(note)) between 5 and 300),
  decided_at timestamptz not null default clock_timestamp(),
  primary key(property_id,operation_id),
  foreign key(device_id,decided_by) references private.devices(id,user_id),
  foreign key(property_id,operation_id) references private.review_items(property_id,operation_id)
);
create index review_author on private.review_items(property_id,actor_id,device_id,submitted_at);
alter table private.review_items enable row level security;
alter table private.review_items force row level security;
alter table private.review_decisions enable row level security;
alter table private.review_decisions force row level security;
revoke all on private.review_items,private.review_decisions from public,anon,authenticated;
grant select,insert on private.review_items,private.review_decisions to vda_writer;
grant select on private.sync_conflicts to vda_writer;
create policy receipt_issue on private.sync_conflicts for select to vda_writer
 using(exists(select from private.receipts r where r.property_id=sync_conflicts.property_id and r.id=operation_id));
create policy review_read on private.review_items for select to vda_writer using(
  exists(select from private.scope(property_id) s where s.is_owner or
    (actor_id=auth.uid() and device_id=s.device and access_revision=s.revision)));
create policy review_insert on private.review_items for insert to vda_writer with check(
  actor_id=auth.uid() and exists(select from private.scope(property_id) s
    where device_id=s.device and access_revision=s.revision));
create policy decision_read on private.review_decisions for select to vda_writer using(
  exists(select from private.review_items i where i.property_id=review_decisions.property_id
    and i.operation_id=review_decisions.operation_id));
create policy decision_insert on private.review_decisions for insert to vda_writer with check(
  decided_by=auth.uid() and exists(select from private.scope(property_id) s where s.is_owner and s.device=device_id));

grant create on schema api to vda_writer;
-- Reapresentar a proposta para conferência nunca executa o comando.
-- O recibo de dependência bloqueada impede um envio tardio do mesmo op_id.
create function api.file_conflict(cmd jsonb, blocker uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 p uuid:=(cmd->>'property_id')::uuid; op uuid:=(cmd->>'op_id')::uuid;
 k text:=cmd->>'kind'; d jsonb:=cmd->'data'; ref uuid:=(d->>'id')::uuid;
 digest_cmd bytea:=sha256(convert_to(cmd::text,'UTF8')); s record; issue text;
 resource text:=case when k in ('register','edit','exit') then 'animals' else k end;
begin
 perform 1 from private.sync_heads where property_id=p for update;
 select * into s from private.scope(p);
 if not found or s.revision is distinct from cmd->>'access_revision' or auth.uid()::text is distinct from cmd->>'actor_id'
    or s.device::text is distinct from cmd->>'device_id' or k is null
    or k not in ('animals','register','edit','exit','weights','movements','lots')
    or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
    or not private.can(p,resource,'read') or not private.can(p,resource,'offline')
    or not private.can(p,resource,case when k in ('edit','exit') then k else 'create' end)
    or (k='movements' and not (private.can(p,'lots','read') and private.can(p,'lots','offline')))
    or (d->>'tag' is not null and not(private.can(p,'identifications','create') and
         private.can(p,'identifications','read') and private.can(p,'identifications','offline')))
    then raise exception 'denied' using errcode='42501'; end if;

 if blocker is not null and not exists(select from private.receipts where property_id=p and id=op) then
   if not exists(select from private.receipts r where r.property_id=p and r.id=blocker and r.outcome='conflict'
     and (r.id::text=cmd->>'depends_on'
       or (k='movements' and r.kind='lots' and r.result_ref::text=d->>'to_lot_id')
       or (k in ('register','edit') and r.kind in ('register','animals') and r.result_ref::text in (d->>'sire',d->>'dam'))))
   then raise exception 'dependency' using errcode='40001'; end if;
   insert into private.receipts(property_id,id,actor_id,device_id,digest,kind,outcome,result_ref)
     values(p,op,auth.uid(),s.device,digest_cmd,k,'conflict',ref);
   insert into private.sync_conflicts(property_id,operation_id,reason,expected_version)
     values(p,op,'dependency',(d->>'base_version')::bigint);
 end if;
 select c.reason into issue from private.receipts r
 join private.sync_conflicts c on (c.property_id,c.operation_id)=(r.property_id,r.id)
 where r.property_id=p and r.id=op and r.outcome='conflict' and r.digest=digest_cmd;
 if not found then raise exception 'receipt' using errcode='40001'; end if;
 insert into private.review_items(property_id,operation_id,actor_id,device_id,access_revision,command,reason,blocked_by)
 values(p,op,auth.uid(),s.device,s.revision,cmd,issue,case when issue='dependency' then blocker end)
 on conflict(property_id,operation_id) do nothing;
 return op;
end $$;

create function api.field_reviews(p uuid, revision text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from private.scope(p) s where s.revision=field_reviews.revision)
    or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
 then raise exception 'denied' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
   'command',i.command,'reason',i.reason,'blocker',i.blocked_by,'submitted',i.submitted_at,
   'decision',case when d.operation_id is not null then jsonb_build_object(
      'by',d.decided_by,'at',d.decided_at,'note',d.note,'seq',d.reviewed_seq::text) end
   ) order by i.submitted_at,i.operation_id),'[]'::jsonb)
   from private.review_items i left join private.review_decisions d using(property_id,operation_id)
   where i.property_id=p);
end $$;

-- Única decisão autorizada: manter a cópia confirmada. Serializar com push e revisão de acesso.
create function api.keep_confirmed(p uuid, revision text, op uuid, expected_seq text, explanation text)
returns uuid language plpgsql security definer set search_path='' as $$
declare current_seq bigint; s record; prior private.review_decisions%rowtype; subject uuid;
begin
 select committed_seq into current_seq from private.sync_heads where property_id=p for update;
 select * into s from private.scope(p);
 if not found or not s.is_owner or s.revision is distinct from revision or current_seq is null
    or not private.can(p,'animals','read') or not private.can(p,'animals','offline')
 then raise exception 'denied' using errcode='42501'; end if;
 select (command->'data'->>'id')::uuid into subject from private.review_items where property_id=p and operation_id=op;
 if not found then raise exception 'unavailable' using errcode='40001'; end if;
 select * into prior from private.review_decisions where property_id=p and operation_id=op;
 if found then
   if prior.decided_by=auth.uid() and prior.reviewed_seq::text=expected_seq and prior.note=btrim(explanation)
     then return op; end if;
   raise exception 'already_decided' using errcode='40001';
 end if;
 if current_seq::text is distinct from expected_seq then raise exception 'stale' using errcode='40001'; end if;
 insert into private.review_decisions(property_id,operation_id,decided_by,device_id,reviewed_seq,note)
 values(p,op,auth.uid(),s.device,current_seq,btrim(explanation));
 insert into private.audit_log(property_id,actor_id,operation_id,action,entity_id,changes)
 values(p,auth.uid(),op,'keep_confirmed',subject,jsonb_build_object('reviewed_seq',current_seq,'device',s.device));
 return op;
end $$;
alter function api.file_conflict(jsonb,uuid) owner to vda_writer;
alter function api.field_reviews(uuid,text) owner to vda_writer;
alter function api.keep_confirmed(uuid,text,uuid,text,text) owner to vda_writer;
revoke all on function api.file_conflict(jsonb,uuid),api.field_reviews(uuid,text),api.keep_confirmed(uuid,text,uuid,text,text) from public,anon;
grant execute on function api.file_conflict(jsonb,uuid),api.field_reviews(uuid,text),api.keep_confirmed(uuid,text,uuid,text,text) to authenticated;
revoke create on schema api from vda_writer;
