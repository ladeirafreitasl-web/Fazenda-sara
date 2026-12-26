import postgres from "postgres";
import { z } from "zod";
import { gateway } from "./auth";
import { SessionStore } from "./sessions";
import { createApp } from "./app";

const secret = z.string().regex(/^[a-f0-9]{64}$/);
const loopback = z.string().regex(/^http:\/\/127\.0\.0\.1:\d{2,5}$/);
async function start() {
  const env = z
    .object({
      APP_ORIGIN: loopback,
      VDA_PROPERTY_TIMEZONES: z.string().optional(),
      SUPABASE_URL: loopback,
      SUPABASE_PUBLISHABLE_KEY: z.string().startsWith("sb_publishable_"),
      DATABASE_URL: z.string().refine((value) => {
        const url = new URL(value);
        return (
          ["postgresql:", "postgres:"].includes(url.protocol) &&
          url.hostname === "127.0.0.1" &&
          !!url.username &&
          !!url.password &&
          !url.search
        );
      }),
      SESSION_COOKIE_KEY: secret,
      SESSION_ENCRYPTION_KEY: secret,
      CODE_HMAC_KEY: secret,
      OFFLINE_PRIVATE_JWK: z.string().min(1),
    })
    .parse(process.env);
  if (
    new Set([
      env.SESSION_COOKIE_KEY,
      env.SESSION_ENCRYPTION_KEY,
      env.CODE_HMAC_KEY,
    ]).size !== 3
  )
    throw Error();
  const signingKey = await crypto.subtle.importKey(
    "jwk",
    JSON.parse(env.OFFLINE_PRIVATE_JWK),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const sql = postgres(env.DATABASE_URL, {
    max: 4,
    connect_timeout: 5,
    idle_timeout: 15,
    onnotice: () => {},
  });
  const [role] =
    await sql`select current_user from pg_roles where rolname=current_user
  and not (rolsuper or rolcreaterole or rolcreatedb or rolbypassrls or rolreplication)
  and pg_has_role(current_user,'vda_gateway','usage') and not pg_has_role(current_user,'vda_writer','member')
  and not pg_has_role(current_user,'vda_acl','member')`;
  if (!role) {
    await sql.end();
    throw Error();
  }
  const propertyTimeZones = z
    .record(
      z.uuid(),
      z
        .string()
        .min(1)
        .max(100)
        .refine((zone) => {
          try {
            new Intl.DateTimeFormat("pt-BR", { timeZone: zone });
            return true;
          } catch {
            return false;
          }
        }),
    )
    .parse(JSON.parse(env.VDA_PROPERTY_TIMEZONES || "{}"));
  const app = createApp({
    propertyTimeZones,
    origin: env.APP_ORIGIN,
    cookieSecret: env.SESSION_COOKIE_KEY,
    signingKey,
    codeKey: Buffer.from(env.CODE_HMAC_KEY, "hex"),
    store: new SessionStore(
      sql,
      Buffer.from(env.SESSION_ENCRYPTION_KEY, "hex"),
    ),
    provider: gateway(sql, env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY),
  });
  app.listen(5271, "127.0.0.1", () =>
    console.info("API local em 127.0.0.1 na porta 5271"),
  );
}
start().catch(() => {
  console.error(
    "API não iniciada. Confira a configuração privada e o papel do banco em docs/fundacao.md.",
  );
  process.exitCode = 1;
});
