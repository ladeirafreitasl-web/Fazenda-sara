// Integração opcional em PostgreSQL nativo. Somente socket Unix em diretório privado descartável.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import session from "express-session";
import postgres from "postgres";
import { authFixture, person } from "./database";
import { gateway, type Ticket } from "../server/auth";
import { SessionStore } from "../server/sessions";

const bin = process.env.VDA_PG_BIN;
if (!bin)
  throw Error("Indique VDA_PG_BIN com o diretório dos binários PostgreSQL 17.");
const dir = mkdtempSync(resolve(".npm-cache/pg-test-"));
const cluster = join(dir, "data");
const ctl = join(bin, "pg_ctl");
const sql = postgres({
  path: join(dir, ".s.PGSQL.5432"),
  username: "postgres",
  database: "postgres",
  max: 2,
});
let started = false;
try {
  execFileSync(join(bin, "initdb"), [
    "-D",
    cluster,
    "-U",
    "postgres",
    "-A",
    "trust",
    "--no-locale",
    "--encoding=UTF8",
  ]);
  execFileSync(ctl, [
    "-D",
    cluster,
    "-l",
    join(dir, "pg.log"),
    "-o",
    `-k ${dir} -p 5432 -c listen_addresses=''`,
    "-w",
    "start",
  ]);
  started = true;
  await sql.unsafe(authFixture);
  const path = "supabase/migrations";
  const migrations = readdirSync(path)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const cutoff = migrations.indexOf("20261229000100_precisao_nascimento.sql");
  assert(cutoff > 0);
  async function migrate(files: string[]) {
    for (const name of files)
      await sql.begin((tx) =>
        tx.unsafe(readFileSync(join(path, name), "utf8")),
      );
  }
  await migrate(migrations.slice(0, cutoff));
  const { user, member, device, session: sid } = person();
  const id = () => crypto.randomUUID();
  const p = id();
  const digest = randomBytes(32).toString("hex");
  await sql.begin(async (tx) => {
    await tx`insert into auth.users values(${user})`;
    await tx`insert into core.profiles(id,display_name) values(${user},'Teste')`;
    await tx`insert into core.properties(id,name,timezone,owner_id) values(${p},'Teste','UTC',${user})`;
    await tx`insert into core.memberships(id,property_id,user_id) values(${member},${p},${user})`;
    await tx`insert into private.devices(id,user_id) values(${device},${user})`;
    await tx`insert into private.device_access(property_id,member_id,user_id,device_id,valid_until)
     values(${p},${member},${user},${device},now()+interval '1 day')`;
    await tx`insert into private.login_directory(user_id,code_digest,alias) values(${user},${digest},${id() + "@example.invalid"})`;
  });
  const t: Ticket = {
    user,
    device,
    sid,
    jwt: id(),
    csrf: id(),
    assurance: "aal2",
    expires: Date.now() + 300000,
  };
  const handle = id();
  await sql.begin(async (tx) => {
    await tx`set local role vda_gateway`;
    // O adaptador utiliza apenas o tagged template compartilhado com a transação.
    const connection = tx as unknown as postgres.Sql;
    const adapter = gateway(connection, "", "");
    assert.equal((await adapter.resolve(digest, device))?.user_id, user);
    assert.equal(await adapter.resolve(digest, id()), undefined);
    for (let i = 0; i < 6; i++)
      assert.equal(await adapter.allowed(digest, "loopback"), i < 5);
    const store = new SessionStore(connection, randomBytes(32));
    await new Promise<void>((ok, fail) =>
      store.set(handle, { cookie: new session.Cookie(), field: t }, (e) =>
        e ? fail(e) : ok(),
      ),
    );
    const data = await new Promise<session.SessionData | undefined | null>(
      (ok, fail) => store.get(handle, (e, r) => (e ? fail(e) : ok(r))),
    );
    assert.deepEqual(data?.field, t);
  });
  const command = {
    actor_id: user,
    property_id: p,
    device_id: device,
    kind: "animals",
    access_revision: "1.1.1",
    schema_version: 1,
    op_id: id(),
    occurred_at: new Date().toISOString(),
    depends_on: null,
    data: { id: id(), sex: "F", born_on: null },
  };
  const claims = JSON.stringify({
    sub: user,
    session_id: sid,
    aal: t.assurance,
  });
  const weight = () => ({
    ...command,
    kind: "weights",
    op_id: id(),
    data: {
      id: id(),
      animal_id: command.data.id,
      base_version: "1",
      weight_kg: "310.250",
      method: "manual",
      source_ref: null,
    },
  });
  const assign = (animal_id: string, type: string) => ({
    ...command,
    kind: "identifications",
    op_id: id(),
    occurred_at: new Date().toISOString(),
    data: {
      animal_id,
      id: id(),
      type,
      action: "assign",
      previous: null,
      value: "0009_RFID",
      base_version: "1",
    },
  });
  const push = (
    op:
      | typeof command
      | ReturnType<typeof weight>
      | ReturnType<typeof assign> = command,
    identity = claims,
  ) =>
    sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${identity},true)`;
      const [row] =
        await tx`select api.push_command(${tx.json(op)}::jsonb) as receipt`;
      return row.receipt;
    });
  const [one, two] = await Promise.all([push(), push()]);
  assert.equal(one.status, "applied");
  assert.deepEqual(one, two);
  const [row] = await sql`select count(*)::int as n from core.animals`;
  assert.equal(row.n, 1);
  // A ficha e o recibo existem ANTES da atualização. A fila antiga reenvia o
  // mesmo JSON depois dela. Nenhum dado de teste sai do cluster temporário.
  const legacy = {
    ...command,
    kind: "register",
    op_id: id(),
    data: {
      id: id(),
      base_version: null,
      sex: "F",
      born_on: "2024-02-29",
      entered_on: "2024-03-10",
      exit_on: null,
      reason: null,
      breed: null,
      category: null,
      phase: null,
      origin: null,
      sire: null,
      dam: null,
      tag: null,
    },
  };
  const legacyLot = {
    ...command,
    kind: "lots",
    op_id: id(),
    data: { id: id(), name: "Antes da atualização", code: "LG1" },
  };
  const register = (proposal: typeof legacy | typeof legacyLot = legacy) =>
    sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${claims},true)`;
      const [reply] =
        await tx`select api.push_field(${tx.json(proposal)}::jsonb) as receipt`;
      return reply.receipt;
    });
  const original = await register();
  assert.equal(original.status, "applied");
  const previousLot = await register(legacyLot);
  assert.equal(previousLot.status, "applied");
  await migrate(migrations.slice(cutoff));
  assert.deepEqual(await register(legacyLot), previousLot);
  const [unchanged] =
    await sql`select id, code, name, version::text, description, purpose, category, phase, notes, closed_at,
    (select count(*)::int from core.lot_changes where lot_id=${legacyLot.data.id}) as logs
    from core.lots where property_id=${p} and id=${legacyLot.data.id}`;
  assert.deepEqual(
    { ...unchanged },
    {
      ...legacyLot.data,
      version: "1",
      description: null,
      purpose: null,
      category: null,
      phase: null,
      notes: null,
      closed_at: null,
      logs: 0,
    },
  );
  console.log(
    "Lote anterior à migração · UUID, código, nome, versão e recibo preservados. Campos novos nulos e nenhum evento inventado.",
  );
  assert.deepEqual(await register(), original);
  const history =
    await sql`select a.born_on::text as birth,r.born_on::text as recorded,
     a.date_precision,r.date_precision as recorded_precision,r.approx_age_months,r.age_reference_on
     from core.animals a join core.animal_records r on a.property_id=r.property_id and a.id=r.animal_id
     where a.id=${legacy.data.id}`;
  assert.deepEqual(
    history.map((item) => ({ ...item })),
    [
      {
        birth: "2024-02-29",
        recorded: "2024-02-29",
        date_precision: null,
        recorded_precision: null,
        approx_age_months: null,
        age_reference_on: null,
      },
    ],
  );
  console.log(
    "Atualização de ficha pré-existente · data e recibo preservados sem precisão inferida.",
  );
  // Dois vínculos e aparelhos distintos no mesmo rebanho. A sessão da equipe
  // usa o contrato local de Auth, com as permissões efetivas do PostgreSQL.
  const staff = person();
  await sql.begin(async (tx) => {
    await tx`insert into auth.users values(${staff.user})`;
    await tx`insert into core.profiles(id,display_name) values(${staff.user},'Equipe de teste')`;
    await tx`insert into core.memberships(id,property_id,user_id) values(${staff.member},${p},${staff.user})`;
    await tx`insert into private.devices(id,user_id) values(${staff.device},${staff.user})`;
    await tx`insert into private.device_access(property_id,member_id,user_id,device_id,valid_until)
      values(${p},${staff.member},${staff.user},${staff.device},now()+interval '1 day')`;
    await tx`insert into private.app_sessions(id,user_id,device_id,handle_digest,encrypted_tokens,assurance,expires_at)
      values(${staff.session},${staff.user},${staff.device},${id()},'','aal1',now()+interval '30 minutes')`;
  });
  const permissions = (revision: string, grants: string[]) =>
    sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${claims},true)`;
      const [change] =
        await tx`select api.set_member(${p},${staff.member},${revision},true,${tx.array(grants)}::text[]) as revision`;
      return change.revision;
    });
  const staffClaims = JSON.stringify({
    sub: staff.user,
    session_id: staff.session,
    aal: "aal1",
  });
  const access = [
    "animals.read",
    "animals.offline",
    "weights.read",
    "weights.offline",
  ];
  const staffWeight = (revision: string) => ({
    ...weight(),
    actor_id: staff.user,
    device_id: staff.device,
    access_revision: `1.${revision}.1`,
  });
  const limited = await permissions("1", access);
  await assert.rejects(push(staffWeight(limited), staffClaims), {
    code: "42501",
  });
  const allowed = await permissions(limited, [...access, "weights.create"]);
  const stale = staffWeight(allowed);
  stale.data.weight_kg = "311.000";
  assert.equal((await push(weight())).status, "applied");
  const conflict = await push(stale, staffClaims);
  assert.equal(conflict.status, "conflict");
  assert.equal(conflict.reason, "version");
  assert.equal((await push(stale, staffClaims)).status, "conflict");
  await sql.begin(async (tx) => {
    await tx`set local role authenticated`;
    await tx`select set_config('request.jwt.claims',${staffClaims},true)`;
    const [reported] =
      await tx`select api.file_conflict(${tx.json(stale)}::jsonb,null) as op`;
    assert.equal(reported.op, stale.op_id);
  });
  const [head] =
    await sql`select committed_seq::text as seq from private.sync_heads where property_id=${p}`;
  const decide = (note: string) =>
    sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${claims},true)`;
      const [result] =
        await tx`select api.keep_confirmed(${p},'1.1.1',${stale.op_id},${head.seq},${note}) as op`;
      return result.op;
    });
  const answers = await Promise.allSettled([
    decide("Conferência no curral"),
    decide("Conferência da equipe"),
  ]);
  assert.equal(answers.filter((a) => a.status === "fulfilled").length, 1);
  assert.equal(
    answers.find((a) => a.status === "rejected")?.reason.code,
    "40001",
  );
  const [saved] =
    await sql`select note,(select count(*)::int from private.audit_log where operation_id=${stale.op_id} and action='keep_confirmed') as audit from private.review_decisions where operation_id=${stale.op_id}`;
  assert.equal(await decide(saved.note), stale.op_id);
  assert.equal(saved.audit, 1);
  console.log(
    "Duas decisões concorrentes · uma confirmação, uma revisão recusada e reenvio idempotente.",
  );
  const animals = [id(), id()];
  for (const animal of animals)
    assert.equal(
      (
        await push({
          ...command,
          op_id: id(),
          data: { ...command.data, id: animal },
        })
      ).status,
      "applied",
    );
  const tags = [assign(animals[0], "chip"), assign(animals[1], "electronic")];
  const outcomes = await Promise.all(tags.map((c) => push(c)));
  assert.deepEqual(outcomes.map((r) => r.status).sort(), [
    "applied",
    "conflict",
  ]);
  const [counts] = await sql`select
   (select count(*)::int from core.animal_ids where value_normalized='0009_RFID') as tags,
   (select count(*)::int from core.identification_changes) as changes,
   (select count(*)::int from private.audit_log where action='identifications') as audited,
   (select sum(version)::int from core.animals where id in (${animals[0]},${animals[1]})) as versions`;
  assert.deepEqual(
    { ...counts },
    { tags: 1, changes: 1, audited: 1, versions: 3 },
  );
  console.log(
    "Mesmo código em dois animais e tipos simultâneos · uma única atribuição e nenhuma alteração parcial.",
  );
  // Duas sessões do PostgreSQL, dois usuários e dois aparelhos, no mesmo bloqueio de propriedade.
  const lotAccess = await permissions(allowed, [
    ...access,
    "lots.read",
    "lots.offline",
    "lots.edit",
    "movements.read",
    "movements.offline",
    "movements.create",
  ]);
  const lotCommand = (
    kind: string,
    data: postgres.JSONValue,
    offset: number,
    employee = false,
  ) => ({
    ...command,
    op_id: id(),
    kind,
    data,
    occurred_at: new Date(Date.now() + offset).toISOString(),
    ...(employee
      ? {
          actor_id: staff.user,
          device_id: staff.device,
          access_revision: "1." + lotAccess + ".1",
        }
      : {}),
  });
  const runLot = (cmd: ReturnType<typeof lotCommand>) =>
    sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${cmd.actor_id === user ? claims : staffClaims},true)`;
      const [r] = await tx`select api.push_field(${tx.json(cmd)}) as receipt`;
      return r.receipt;
    });
  const lotId = id();
  const makeLot = lotCommand(
    "lots",
    { id: lotId, code: "LT1", name: "Porteira" },
    -5000,
  );
  assert.equal((await runLot(makeLot)).status, "applied");
  const edit = (name: string, employee = false) =>
    lotCommand(
      "lot_change",
      {
        id: lotId,
        action: "edit",
        base_version: "1",
        detail: {
          name,
          purpose: "Seleção",
          description: null,
          category: "Novilhas",
          phase: "Recria",
          notes: null,
        },
      },
      -3000,
      employee,
    );
  const editPair = [edit("Norte"), edit("Sul", true)];
  const replies = await Promise.all(editPair.map(runLot));
  assert.deepEqual(replies.map((r) => r.status).sort(), [
    "applied",
    "conflict",
  ]);
  for (const [i, op] of editPair.entries())
    assert.deepEqual(await runLot(op), replies[i]);
  const close = (employee = false) =>
    lotCommand(
      "lot_change",
      {
        id: lotId,
        action: "close",
        base_version: "2",
        reason: "Fim do período",
        confirmed: true,
      },
      0,
      employee,
    );
  await assert.rejects(runLot(close(true)), { code: "42501" });
  const mover = {
    ...command,
    op_id: id(),
    data: { ...command.data, id: id() },
  };
  assert.equal((await push(mover)).status, "applied");
  const movement = lotCommand(
    "movements",
    {
      id: id(),
      animal_id: mover.data.id,
      base_version: "1",
      from_lot_id: null,
      to_lot_id: lotId,
      reason: "Entrada concorrente",
    },
    -1000,
    true,
  );
  const ending = close();
  const race = await Promise.all([runLot(ending), runLot(movement)]);
  assert.deepEqual(race.map((r) => r.status).sort(), ["applied", "conflict"]);
  const [cycle] =
    await sql`select closed_at is not null as closed, (select count(*)::int from core.lot_memberships
    where lot_id=${lotId} and upper_inf(valid_period)) as members from core.lots where id=${lotId}`;
  assert.equal(cycle.closed, race[0].status === "applied");
  assert.equal(cycle.members, cycle.closed ? 0 : 1);
  if (!cycle.closed) {
    assert.equal(race[0].reason, "lot_occupied");
    assert.equal(
      (
        await runLot(
          lotCommand(
            "movements",
            {
              id: id(),
              animal_id: mover.data.id,
              base_version: "2",
              from_lot_id: lotId,
              to_lot_id: null,
              reason: "Saída explícita",
            },
            1000,
          ),
        )
      ).status,
      "applied",
    );
    assert.equal(
      (
        await runLot({
          ...close(),
          occurred_at: new Date(Date.now() + 2000).toISOString(),
        })
      ).status,
      "applied",
    );
  }
  const reopen = lotCommand(
    "lot_change",
    {
      id: lotId,
      action: "reopen",
      base_version: "3",
      reason: "Novo período",
      confirmed: true,
    },
    3000,
  );
  const reopened = await runLot(reopen);
  assert.equal(reopened.status, "applied");
  assert.deepEqual(await runLot(reopen), reopened);
  // Entrada emitida enquanto o lote estava fechado, entregue após a reativação.
  const late = lotCommand(
    "movements",
    {
      id: id(),
      animal_id: legacy.data.id,
      base_version: "1",
      from_lot_id: null,
      to_lot_id: lotId,
      reason: "Fila antiga",
    },
    0,
  );
  late.occurred_at = new Date(
    Date.parse(reopen.occurred_at) - 100,
  ).toISOString();
  const refused = await runLot(late);
  assert.equal(refused.status, "conflict");
  const [noPartial] = await sql`select version::text,
    (select count(*)::int from core.events where operation_id=${late.op_id}) as logs
    from core.animals where id=${legacy.data.id}`;
  assert.deepEqual({ ...noPartial }, { version: "1", logs: 0 });
  console.log(
    "Entrada anterior à reativação · conflito sem alteração parcial do animal ou do lote.",
  );
  const [checks] = await sql`select
    (select count(*)::int from core.lot_changes where lot_id=${lotId}) as logs,
    (select count(*)::int from private.audit_log where entity_id=${lotId} and action in ('lot_close','lot_reopen','lot_edit')) as audit,
    (select count(*)::int from core.lot_memberships where lot_id=${lotId} and upper_inf(valid_period)) as members`;
  assert.deepEqual({ ...checks }, { logs: 3, audit: 3, members: 0 });
  console.log(
    "Lotes · duas edições concorrentes, entrada simultânea ao encerramento, restrição de acesso, reenvio e reativação sem vínculos passaram.",
  );
  await permissions(lotAccess, access);
  await assert.rejects(push(stale, staffClaims), { code: "42501" });
  const [result] =
    await sql`select count(*)::int as n, min(weight_kg)::float as kg,
    (select count(*)::int from private.sync_conflicts where operation_id = ${stale.op_id}) as conflicts
    from core.weights where animal_id = ${command.data.id}`;
  assert.deepEqual({ ...result }, { n: 1, kg: 310.25, conflicts: 1 });
  await sql.begin(async (tx) => {
    await tx`set local role vda_gateway`;
    const store = new SessionStore(
      tx as unknown as postgres.Sql,
      randomBytes(32),
    );
    await new Promise<void>((ok, fail) =>
      store.destroy(handle, (e) => (e ? fail(e) : ok())),
    );
  });
  await assert.rejects(push(), { code: "42501" });
  console.log(
    "PostgreSQL nativo passou em migrações, diretório, limites, sessão, reenvios simultâneos, permissões da equipe, conflito de versão e revogação.",
  );
} finally {
  await sql.end();
  if (started) execFileSync(ctl, ["-D", cluster, "-m", "fast", "-w", "stop"]);
  rmSync(dir, { recursive: true });
}
