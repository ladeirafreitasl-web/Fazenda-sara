import { testPair } from "./two-users";
import { TOTP } from "otpauth";
import { fieldBrowser } from "./field-browser";
// Integração descartável com os binários oficiais. Nunca lê credenciais de uma instância existente.
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { createServer, request, type Server } from "node:http";
import { once } from "node:events";
import { randomBytes, randomUUID as id } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import postgres from "postgres";
import { createApp } from "../server/app";
import { codeDigest, gateway } from "../server/auth";
import { SessionStore } from "../server/sessions";

const bin = process.env.VDA_PG_BIN,
  authBin = process.env.VDA_AUTH_BIN,
  restBin = process.env.VDA_REST_BIN;
if (!bin || !authBin || !restBin)
  throw Error("Informe VDA_PG_BIN, VDA_AUTH_BIN e VDA_REST_BIN.");
const dir = mkdtempSync(resolve(".npm-cache/live-"));
const cluster = join(dir, "db"),
  ctl = join(bin, "pg_ctl");
const host = "127.0.0.1";
const origin = "http://127.0.0.1:4396",
  url = "http://127.0.0.1:55433";
const secret = () => randomBytes(32).toString("hex");
const jwt = secret(),
  authPass = secret(),
  restPass = secret(),
  appPass = secret(),
  codeKey = randomBytes(32);
const dsn = (user: string, password: string) =>
  `postgresql://${user}:${password}@127.0.0.1:55432/postgres?sslmode=disable`;
const sql = postgres({
  path: join(dir, ".s.PGSQL.55432"),
  username: "postgres",
  database: "postgres",
  onnotice: () => {},
});
const client = postgres(dsn("app_test", appPass), { onnotice: () => {} });
const children: ChildProcess[] = [],
  servers: Server[] = [];
let started = false;
async function service(
  file: string,
  env: Record<string, string>,
  health: string,
) {
  const child = spawn(file, [], {
    env: { ...env, HOME: dir, PATH: process.env.PATH },
    cwd: dir,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  let log = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (data) => {
      log = (log + data.toString()).slice(-3000);
    });
  for (let n = 0; n < 140; n++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(health)).ok) return;
    } catch {
      /* aguarda a inicialização */
    }
    await pause(100);
  }
  const summary = log
    .replace(/postgres(ql)?:\S+|[\da-f]{32,}/gi, "[privado]")
    .split("\n")
    .filter((s) => /error|fatal|fail/i.test(s))
    .at(-1);
  throw Error("Falha ao iniciar " + file + " " + summary?.slice(0, 260));
}
try {
  execFileSync(join(bin, "initdb"), [
    "-D",
    cluster,
    "-U",
    "postgres",
    "--auth-local=trust",
    "--auth-host=scram-sha-256",
    "--no-locale",
    "--encoding=UTF8",
  ]);
  execFileSync(ctl, [
    "-D",
    cluster,
    "-l",
    join(dir, "pg.log"),
    "-o",
    `-k ${dir} -p 55432 -h 127.0.0.1`,
    "-w",
    "start",
  ]);
  started = true;
  await sql.unsafe(`create role auth_local login password '${authPass}';
 create role rest_local login noinherit password '${restPass}';
 create role app_test login password '${appPass}';
 create schema auth authorization auth_local;
 alter role auth_local set search_path to auth, public;
 grant create on database postgres to auth_local;
 create role authenticated nologin;
 create role anon nologin;
 grant authenticated,anon to rest_local;
 create schema extensions;
 grant usage on schema auth to authenticated,anon;`);
  await service(
    authBin,
    {
      GOTRUE_DB_DRIVER: "postgres",
      GOTRUE_DB_DATABASE_URL: dsn("auth_local", authPass),
      GOTRUE_DB_NAMESPACE: "auth",
      GOTRUE_API_HOST: host,
      GOTRUE_API_PORT: "55434",
      API_EXTERNAL_URL: url + "/auth/v1",
      GOTRUE_SITE_URL: origin,
      GOTRUE_JWT_SECRET: jwt,
      GOTRUE_JWT_ISSUER: url + "/auth/v1",
      GOTRUE_JWT_AUD: "authenticated",
      GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
      GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
      GOTRUE_DISABLE_SIGNUP: "true",
      GOTRUE_MFA_TOTP_ENROLL_ENABLED: "true",
      GOTRUE_MFA_TOTP_VERIFY_ENABLED: "true",
    },
    "http://127.0.0.1:55434/health",
  );
  console.log("Supabase Auth ativo.");
  for (const f of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await sql.begin((tx) =>
      tx.unsafe(readFileSync("supabase/migrations/" + f, "utf8")),
    );
  await sql`grant vda_gateway to app_test`;
  await service(
    restBin,
    {
      PGRST_SERVER_HOST: host,
      PGRST_SERVER_PORT: "55435",
      PGRST_DB_URI: dsn("rest_local", restPass),
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_DB_SCHEMAS: "api",
      PGRST_JWT_SECRET: jwt,
      PGRST_ADMIN_SERVER_PORT: "55436",
      PGRST_ADMIN_SERVER_HOST: host,
    },
    "http://127.0.0.1:55436/ready",
  );
  const proxy = createServer((req, res) => {
    const auth = req.url?.startsWith("/auth/v1/");
    const r = request(
      {
        host,
        port: auth ? 55434 : 55435,
        method: req.method,
        path: req.url?.slice(8),
        headers: req.headers,
      },
      (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      },
    );
    r.on("error", () => res.writeHead(502).end());
    req.pipe(r);
  }).listen(55433, host);
  servers.push(proxy);
  await once(proxy, "listening");
  const token = await new SignJWT({ role: "service_role" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(jwt));
  const admin = createClient(url, token, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const alias = id() + "@example.invalid",
    password = secret(),
    code = secret().slice(0, 12);
  const created = await admin.auth.admin.createUser({
    email: alias,
    password,
    email_confirm: true,
  });
  if (created.error)
    throw Error("Admin " + created.error.status + " " + created.error.code);
  const user = created.data.user.id,
    p = id(),
    member = id(),
    device = id();
  await sql.begin(async (tx) => {
    await tx`insert into core.profiles(id,display_name) values(${user},'Titular de teste')`;
    await tx`insert into core.properties(id,name,timezone,owner_id) values(${p},'Propriedade de teste','America/Sao_Paulo',${user})`;
    await tx`insert into core.memberships(id,property_id,user_id) values(${member},${p},${user})`;
    await tx`insert into private.devices(id,user_id) values(${device},${user})`;
    await tx`insert into private.device_access(property_id,member_id,user_id,device_id,valid_until)
     values(${p},${member},${user},${device},now()+interval '1 day')`;
    await tx`insert into private.login_directory(user_id,code_digest,alias) values(${user},${codeDigest(code, codeKey)},${alias})`;
  });
  const anonKey = await new SignJWT({ role: "anon" })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(jwt));
  const auth = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signup = await auth.auth.signUp({
    email: id() + "@example.invalid",
    password: secret(),
  });
  assert.equal(signup.error?.code, "signup_disabled");
  assert.equal(
    (await auth.auth.signInWithPassword({ email: alias, password })).error,
    null,
  );
  const direct = await auth.schema("api").rpc("my_properties");
  assert.equal(direct.error?.code, undefined);
  assert.deepEqual(direct.data, []);
  const keys = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const api = createApp({
    propertyTimeZones: { [p]: "America/Sao_Paulo" },
    origin,
    cookieSecret: secret(),
    signingKey: keys.privateKey,
    codeKey,
    store: new SessionStore(client, randomBytes(32)),
    provider: gateway(client, url, anonKey),
  });
  const server = api.listen(5271, host);
  servers.push(server);
  await once(server, "listening");
  const headers: Record<string, string> = {
    origin,
    "content-type": "application/json",
  };
  async function post(path: string, body: object, expected = 200) {
    const r = await fetch("http://127.0.0.1:5271/api/" + path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    assert.equal(r.status, expected, path + " HTTP " + r.status);
    if (path === "session" && r.ok)
      headers.cookie = r.headers.get("set-cookie")!.split(";")[0];
    return r.json();
  }
  const login = { device_id: device, code, password };
  await post("session", { ...login, password: secret() }, 401);
  const session = await post("session", login);
  headers["x-csrf-token"] = session.csrf;
  assert.equal(session.actor_id, user);
  await post("sync/handshake", { p: id() }, 403);
  await post("sync/handshake", { p });
  await post("sync/pull", { p, revision: "1.1.1" });
  await post("sync/animals-v2", { p, revision: "1.1.1" });
  await post("sync/animals-v2", { p: id(), revision: "1.1.1" }, 403);
  await post("sync/animals-v4", { p, revision: "1.1.1" });
  await post("sync/animals-v4", { p: id(), revision: "1.1.1" }, 403);
  await post("sync/animals-v3", { p, revision: "1.1.1" });
  await post("sync/animals-v3", { p: id(), revision: "1.1.1" }, 403);
  await post("logout", {});
  await post("sync/handshake", { p }, 401);
  console.log(
    "Auth e PostgREST reais em loopback: cadastro público bloqueado, senha, JWT direto negado, sessão, isolamento e saída passaram.",
  );
  const groupPair = process.env.VDA_PAIR === "groups";
  const lotPair = groupPair || process.env.VDA_PAIR === "lots";
  if (process.env.VDA_PAIR === "1" || lotPair) {
    const staffAlias = id() + "@example.invalid";
    const staffLogin = {
      device_id: id(),
      code: secret().slice(0, 12),
      password: secret(),
    };
    const employee = await admin.auth.admin.createUser({
      email: staffAlias,
      password: staffLogin.password,
      email_confirm: true,
    });
    assert.ifError(employee.error);
    const colleague = employee.data.user!.id,
      access = id();
    await sql.begin(async (tx) => {
      await tx`insert into core.profiles(id,display_name) values(${colleague},'Funcionário de teste')`;
      await tx`insert into core.memberships(id,property_id,user_id) values(${access},${p},${colleague})`;
      await tx`insert into private.devices(id,user_id) values(${staffLogin.device_id},${colleague})`;
      await tx`insert into private.device_access(property_id,member_id,user_id,device_id,valid_until)
        values(${p},${access},${colleague},${staffLogin.device_id},now()+interval '1 day')`;
      await tx`insert into private.login_directory(user_id,code_digest,alias) values(${colleague},${codeDigest(staffLogin.code, codeKey)},${staffAlias})`;
      await tx`insert into core.member_grants(property_id,member_id,permission_id,granted_by)
        select ${p},${access},id,${user} from core.permissions where resource in ('animals','weights','identifications') and (action in ('read','offline') or resource in ('weights','identifications') and action='create' or resource='animals' and action='edit')`;
    });
    if (lotPair)
      await sql`insert into core.member_grants(property_id,member_id,permission_id,granted_by)
        select ${p},${access},id,${user} from core.permissions
        where (resource='lots' and action in ('read','offline','edit'))
          or (resource='movements' and action in ('read','offline','create'))`;
    await testPair(keys.publicKey, login, staffLogin, async () => {
      await sql`update private.device_access set revoked_at=now(),scope_revision=scope_revision+1
        where property_id=${p} and device_id=${staffLogin.device_id}`;
    });
    if (groupPair) {
      const [check] = await sql`select
       (select count(*)::int from core.events where group_size=2 and group_notes='Dupla conferência no curral') as headers,
       (select count(*)::int from core.movements) as movements,
       (select count(*)::int from core.lot_memberships m join core.lots l on l.id=m.lot_id where upper_inf(m.valid_period) and l.code='G1') as members,
       (select count(*)::int from core.lots where code='G2' and closed_at is not null) as closed,
       (select count(*)::int from private.review_items where reason='group_member' and jsonb_array_length(command->'data'->'members')=2) as stale,
       (select count(*)::int from private.review_items where reason='group_destination' and jsonb_array_length(command->'data'->'members')=2) as destination,
       (select count(*)::int from private.review_decisions where decided_by=${user}) as decisions,
       (select count(*)::int from private.audit_log where action='group_move') as audits`;
      assert.deepEqual(
        { ...check },
        {
          headers: 1,
          movements: 2,
          members: 2,
          closed: 1,
          stale: 1,
          destination: 1,
          decisions: 2,
          audits: 1,
        },
      );
      console.log(
        "PostgreSQL · uma coletiva auditada, dois participantes, duas propostas inteiras e duas decisões. Nenhuma entrada no destino encerrado.",
      );
    } else if (lotPair) {
      const [cycle] = await sql`select
      (select count(*)::int from core.lots where code='C01' and purpose='Recria' and version=4 and closed_at is null) as active,
      (select count(*)::int from core.lot_changes) as changes,
      (select count(*)::int from private.review_items where command->>'kind'='lot_change') as proposed,
      (select count(*)::int from private.review_items where reason='lot_occupied' and command->'data'->>'reason'='Encerrar antes de nova entrada') as occupied,
      (select count(*)::int from private.review_decisions where decided_by=${user} and note='Conferi a versão com a equipe.') as decisions,
      (select count(*)::int from core.lot_memberships where upper_inf(valid_period)) as members,
      (select count(*)::int from core.movements) as movements,
      (select count(*)::int from private.audit_log where action in ('lot_edit','lot_close','lot_reopen')) as audited`;
      assert.deepEqual(
        { ...cycle },
        {
          active: 1,
          changes: 3,
          proposed: 2,
          occupied: 1,
          decisions: 2,
          members: 0,
          movements: 2,
          audited: 3,
        },
      );
      console.log(
        "PostgreSQL · lote ativo v4, zero vínculos, duas movimentações, três alterações auditadas, duas propostas e decisões preservadas.",
      );
    } else {
      const [result] = await sql`select
       (select count(*)::int from core.weights) as weights,
       (select count(*)::int from core.identification_changes where action='replace') as replacements,
       (select count(*)::int from core.animal_records where action='edit') as edits,
       (select count(*)::int from core.animal_ids where upper_inf(valid_period)) as active_tags,
       (select count(*)::int from private.review_items) as proposed,
       (select count(*)::int from private.review_decisions where decided_by=${user}) as decisions,
       (select count(*)::int from private.audit_log where action='keep_confirmed' and actor_id=${user}) as audited`;
      assert.deepEqual(
        { ...result },
        {
          weights: 1,
          proposed: 3,
          decisions: 3,
          audited: 3,
          replacements: 1,
          edits: 1,
          active_tags: 1,
        },
      );
      console.log(
        "PostgreSQL · uma pesagem, uma substituição, uma edição, três propostas, três decisões e três auditorias.",
      );
    }
  } else if (process.env.VDA_BROWSER === "1") {
    const enrollment = await auth.auth.mfa.enroll({ factorType: "totp" });
    if (enrollment.error)
      throw Error("Falha ao cadastrar TOTP " + enrollment.error.code);
    const factor = new TOTP({ secret: enrollment.data.totp.secret });
    const lastUse = Date.now();
    const verify = await auth.auth.mfa.challengeAndVerify({
      factorId: enrollment.data.id,
      code: factor.generate(),
    });
    if (verify.error)
      throw Error("Falha ao verificar TOTP " + verify.error.code);
    await fieldBrowser(keys.publicKey, login, factor, lastUse);
    const [counts] =
      await sql`select (select count(*)::int from core.animals) as animals,(select count(*)::int from core.animals where current_status='closed') as closed,(select count(*)::int from core.weights) as weights,(select count(*)::int from core.movements) as moves,(select count(*)::int from core.animal_records) as records`;
    assert.deepEqual(
      { ...counts },
      {
        animals: 4,
        closed: 1,
        weights: 1,
        moves: process.env.VDA_UPDATE ? 1 : 4,
        records: 6,
      },
    );
    const chronology =
      await sql`select date_precision, born_on::text, approx_age_months,age_reference_on::text from core.animal_records`;
    if (!process.env.VDA_UPDATE) {
      const [edited] =
        await sql`select count(*)::int as edits from core.lot_changes where action='edit' and subsequent->>'purpose'='Acompanhamento offline'`;
      assert.equal(edited.edits, 1);
      const [summary] = await sql`select
       (select count(*)::int from core.events where group_size=3) as headers,
       (select count(*)::int from core.lot_memberships m join core.lots l on l.id=m.lot_id where l.code='T02' and upper_inf(m.valid_period)) as members,
       (select count(*)::int from core.lots where closed_at is null) as active`;
      assert.deepEqual({ ...summary }, { headers: 1, members: 3, active: 2 });
    }
    if (
      process.env.VDA_UPDATE &&
      !["09.1-D", "09.1-E"].includes(process.env.VDA_UPDATE)
    ) {
      assert.equal(
        chronology.filter(
          (r) => r.born_on === "2024-02-29" && r.date_precision === null,
        ).length,
        2,
      );
      assert(chronology.every((r) => r.date_precision === null));
    } else {
      assert.equal(
        chronology.filter(
          (r) =>
            r.date_precision === "approximate" &&
            r.born_on === null &&
            r.approx_age_months === 14 &&
            r.age_reference_on === "2026-01-10",
        ).length,
        2,
      );
      assert.equal(
        chronology.filter(
          (r) => r.date_precision === "estimated" && r.born_on === "2025-01-05",
        ).length,
        4,
      );
    }
    console.log("PostgreSQL · contagens finais conferidas sem duplicatas.");
  }
} finally {
  for (const server of servers) server.close();
  await client.end();
  await sql.end();
  for (const child of children) if (child.exitCode === null) child.kill();
  if (started) execFileSync(ctl, ["-D", cluster, "-m", "fast", "-w", "stop"]);
  rmSync(dir, { recursive: true });
}
