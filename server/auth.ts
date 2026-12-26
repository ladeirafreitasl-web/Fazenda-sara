import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes } from "node:crypto";
import { decodeJwt, SignJWT } from "jose";
import { z } from "zod";
import type postgres from "postgres";
import {
  loginSchema,
  permitAudience,
  permitIssuer,
  permitKeyId,
  type Scope,
} from "../src/domain/field";

export interface Identity {
  user_id: string;
  alias: string;
}
export type Login = z.infer<typeof loginSchema>;
export interface Ticket {
  user: string;
  device: string;
  sid: string;
  jwt: string;
  assurance: "aal1" | "aal2";
  expires: number;
  csrf: string;
}
export interface Gateway {
  allowed: (digest: string, ip: string) => Promise<boolean>;
  resolve: (digest: string, device: string) => Promise<Identity | undefined>;
  authenticate: (identity: Identity, login: Login) => Promise<Ticket | null>;
  verify: (ticket: Ticket) => Promise<boolean>;
  end: (ticket: Ticket) => Promise<void>;
  rpc: (
    ticket: Ticket,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<unknown>;
}
export class Failure extends Error {
  constructor(readonly status: number) {
    super("Falha na operação");
  }
}

export function codeDigest(code: string, key: Buffer) {
  return createHmac("sha256", key).update(code.toUpperCase()).digest("hex");
}
export async function login(
  gateway: Gateway,
  body: unknown,
  ip: string,
  key: Buffer,
) {
  const parsed = loginSchema.safeParse(body);
  const digest = codeDigest(parsed.success ? parsed.data.code : "", key);
  const source = createHmac("sha256", key)
    .update("ip:" + ip)
    .digest("hex");
  if (!(await gateway.allowed(digest, source)) || !parsed.success) return null;
  const identity = await gateway.resolve(digest, parsed.data.device_id);
  if (!identity) return null;
  const ticket = await gateway.authenticate(identity, parsed.data);
  return ticket?.user === identity.user_id &&
    ticket.device === parsed.data.device_id
    ? ticket
    : null;
}
export async function signPermit(
  scope: Scope,
  key: CryptoKey,
  timeZone?: string,
) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ scope, timeZone })
    .setIssuer(permitIssuer)
    .setAudience(permitAudience)
    .setProtectedHeader({ alg: "ES256", kid: permitKeyId, typ: "JWT" })
    .setIssuedAt(now)
    .setExpirationTime(Math.min(scope.valid_until, now + 86400))
    .sign(key);
}

export function gateway(sql: postgres.Sql, url: string, key: string): Gateway {
  const client = () =>
    createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  // O SDK consulta Auth antes de interpretarmos os campos do JWT.
  async function checked(jwt: string, user: string) {
    const { data, error } = await client().auth.getUser(jwt);
    if (error || !data.user || data.user.id !== user) return null;
    const claims = z
      .object({
        sub: z.literal(user),
        iss: z.literal(url + "/auth/v1"),
        aud: z.literal("authenticated"),
        session_id: z.uuid(),
        aal: z.enum(["aal1", "aal2"]),
        exp: z.int(),
      })
      .safeParse(decodeJwt(jwt));
    return claims.success && claims.data.exp * 1000 > Date.now()
      ? claims.data
      : null;
  }
  return {
    async allowed(digest, ip) {
      const rows = await sql<{ digest: string; hits: number }[]>`
   insert into private.rate_windows(digest,bucket,hits)
   select tag,date_trunc('minute',now()),1 from unnest(array[${digest},${ip},'global']::text[]) tag order by tag
   on conflict(bucket,digest) do update set hits=private.rate_windows.hits+1 returning digest,hits`;
      return rows.every(
        (row) =>
          row.hits <=
          (row.digest === digest ? 5 : row.digest === ip ? 30 : 100),
      );
    },
    async resolve(digest, device) {
      const [row] = await sql<
        Identity[]
      >`select l.user_id,l.alias from private.login_directory l
    join private.devices d on d.user_id=l.user_id join core.profiles u on u.id=l.user_id
    where l.code_digest=${digest} and d.id=${device} and u.active and l.active and d.revoked_at is null`;
      return row;
    },
    async authenticate(identity, input) {
      const { auth } = client();
      const { error, data } = await auth.signInWithPassword({
        email: identity.alias,
        password: input.password,
      });
      if (error || !data.session || data.user.id !== identity.user_id)
        return null;
      let jwt = data.session.access_token;
      const factors =
        data.user.factors?.filter((f) => f.status === "verified") ?? [];
      if (factors.length) {
        const factor = factors.find((f) => f.factor_type === "totp");
        if (!factor || !input.otp) return null;
        const result = await auth.mfa.challengeAndVerify({
          factorId: factor.id,
          code: input.otp,
        });
        if (result.error) return null;
        jwt = result.data.access_token;
      }
      const claims = await checked(jwt, identity.user_id);
      if (!claims || (factors.length > 0 && claims.aal !== "aal2")) return null;
      return {
        user: claims.sub,
        device: input.device_id,
        sid: claims.session_id,
        jwt,
        assurance: claims.aal,
        expires: Math.min(claims.exp * 1000, Date.now() + 3599000),
        csrf: randomBytes(32).toString("base64url"),
      };
    },
    async verify(t) {
      const claims = await checked(t.jwt, t.user);
      return claims?.session_id === t.sid && claims.aal === t.assurance;
    },
    async end(t) {
      // O endpoint de saída exige só o JWT do usuário e a chave publicável.
      const result = await client().auth.admin.signOut(t.jwt, "local");
      if (result.error) throw new Failure(503);
    },
    async rpc(t, name, args) {
      const user = createClient(url, key, { accessToken: async () => t.jwt });
      const { data, error } = await user.schema("api").rpc(name, args);
      if (error)
        throw new Failure(
          error.code === "42501"
            ? 403
            : error.code === "40001"
              ? 409
              : error.code === "54000"
                ? 413
                : 503,
        );
      return data;
    },
  };
}
