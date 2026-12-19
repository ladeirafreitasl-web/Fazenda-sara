import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readdirSync, readFileSync } from "node:fs";

export const authFixture = `
 create role authenticated nologin;
 create role anon nologin;
 create schema auth;
 create schema extensions;
 create table auth.users(id uuid primary key);
 create function auth.jwt() returns jsonb language sql stable as $$
 select nullif(current_setting('request.jwt.claims', true),'')::jsonb $$;
 create function auth.uid() returns uuid language sql stable as $$
 select (auth.jwt()->>'sub')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 `;
// Contrato local mínimo do PostgREST. Este banco é descartável e nunca usa DATABASE_URL.
export async function migrate() {
  const db = new PGlite({ extensions: { btree_gist } });
  await db.exec(authFixture);
  const dir = "supabase/migrations";
  for (const name of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    try {
      await db.exec(
        "begin;\n" + readFileSync(dir + "/" + name, "utf8") + "\ncommit;",
      );
    } catch (error) {
      const e = error as Error & { position?: string; detail?: string };
      throw Error([name, e.message, e.position, e.detail].join(" "));
    }
  }
  return db;
}

export function person() {
  return {
    user: crypto.randomUUID(),
    device: crypto.randomUUID(),
    session: crypto.randomUUID(),
    member: crypto.randomUUID(),
  };
}
export type Person = ReturnType<typeof person>;
export async function provision(
  db: PGlite,
  p: string,
  u: Person,
  owner = false,
) {
  const { user, device, session, member } = u;
  // Apenas UUIDs aleatórios do teste. A transação respeita a FK diferível da titular.
  await db.exec(`reset role; begin;
 insert into auth.users values('${user}');
 insert into core.profiles(id,display_name) values('${user}','Teste');
 ${owner ? `insert into core.properties(id,name,timezone,owner_id) values('${p}','Teste','America/Sao_Paulo','${user}');` : ""}
 insert into core.memberships(id,property_id,user_id) values('${member}','${p}','${user}');
 insert into private.devices(id,user_id) values('${device}','${user}');
 insert into private.device_access(property_id,member_id,user_id,device_id,valid_until)
 values('${p}','${member}','${user}','${device}',now()+interval '2 days');
 insert into private.app_sessions(id,user_id,device_id,handle_digest,encrypted_tokens,assurance,expires_at)
 values('${session}','${user}','${device}',gen_random_uuid()::text,'','aal2',now()+interval '30 minutes');
 commit;`);
}
export async function identify(db: PGlite, u: Person, aal = "aal2") {
  await db.exec("reset role;set role authenticated");
  await db.query("select set_config('request.jwt.claims',$1,false)", [
    JSON.stringify({ sub: u.user, session_id: u.session, aal }),
  ]);
}
export async function call<T = unknown>(
  db: PGlite,
  sql: string,
  args: unknown[] = [],
) {
  const r = await db.query<{ value: T }>(
    "select (select " + sql + ") as value",
    args,
  );
  return r.rows[0]?.value;
}
