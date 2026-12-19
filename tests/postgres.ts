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
  for (const name of readdirSync(path)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await sql.begin((tx) => tx.unsafe(readFileSync(join(path, name), "utf8")));
  }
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
    assurance: "aal1",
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
  const push = () =>
    sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claims',${claims},true)`;
      const [row] =
        await tx`select api.push_command(${tx.json(command)}::jsonb) as receipt`;
      return row.receipt;
    });
  const [one, two] = await Promise.all([push(), push()]);
  assert.equal(one.status, "applied");
  assert.deepEqual(one, two);
  const [row] = await sql`select count(*)::int as n from core.animals`;
  assert.equal(row.n, 1);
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
    "PostgreSQL nativo passou em migrações, diretório, limites, sessão, reenvios simultâneos e revogação.",
  );
} finally {
  await sql.end();
  if (started) execFileSync(ctl, ["-D", cluster, "-m", "fast", "-w", "stop"]);
  rmSync(dir, { recursive: true });
}
