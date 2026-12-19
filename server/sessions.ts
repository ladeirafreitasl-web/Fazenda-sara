import session from "express-session";
import type postgres from "postgres";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import type { Ticket } from "./auth";

declare module "express-session" {
  interface SessionData {
    field?: Ticket;
  }
}
const digest = (handle: string) =>
  createHash("sha256").update(handle).digest("hex");

export function seal(data: session.SessionData, key: Buffer, handle: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(digest(handle)));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(data)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    "base64",
  );
}
export function unseal(
  value: string,
  key: Buffer,
  handle: string,
): session.SessionData {
  const bytes = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  decipher.setAAD(Buffer.from(digest(handle)));
  return JSON.parse(
    Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]).toString(),
  );
}

// Identificador novo a cada login. Não há atualização de token nem extensão do prazo absoluto.
export class SessionStore extends session.Store {
  constructor(
    private sql: postgres.Sql,
    private key: Buffer,
  ) {
    super();
  }
  get(
    handle: string,
    done: (error: unknown, data?: session.SessionData | null) => void,
  ) {
    this.sql<
      { encrypted_tokens: string }[]
    >`update private.app_sessions s set last_seen_at=clock_timestamp()
   from private.devices d, core.profiles u, private.login_directory l
   where s.handle_digest=${digest(handle)} and s.expires_at>now() and s.revoked_at is null
    and s.last_seen_at>now()-interval '15 minutes' and s.device_id=d.id and d.revoked_at is null
    and u.id=s.user_id and u.active and l.user_id=u.id and l.active returning s.encrypted_tokens`
      .then((rows) =>
        rows[0] ? unseal(rows[0].encrypted_tokens, this.key, handle) : null,
      )
      .then((data) => done(null, data), done);
  }
  set(
    handle: string,
    data: session.SessionData,
    done: (error?: unknown) => void,
  ) {
    const t = data.field;
    if (!t) return done(new Error("Sessão incompleta"));
    // O middleware pode repetir save() ao finalizar uma resposta após regenerate().
    // A segunda gravação deve reconhecer somente a mesma sessão, sem reativá-la.
    const key = digest(handle);
    this
      .sql`insert into private.app_sessions(id,user_id,device_id,handle_digest,encrypted_tokens,assurance,expires_at)
   values(${t.sid},${t.user},${t.device},${digest(handle)},${seal(data, this.key, handle)},${t.assurance},${new Date(t.expires)})
   on conflict(id) do nothing returning id`
      .then(async (rows) => {
        if (rows.length) return;
        const [existing] = await this.sql`select id from private.app_sessions
        where id=${t.sid} and handle_digest=${key} and user_id=${t.user} and device_id=${t.device}
        and revoked_at is null and expires_at>now()`;
        if (!existing) throw Error("Sessão não reconhecida");
      })
      .then(() => done(), done);
  }
  destroy(handle: string, done: (error?: unknown) => void) {
    this
      .sql`update private.app_sessions set revoked_at=clock_timestamp(),encrypted_tokens=null
   where handle_digest=${digest(handle)} and revoked_at is null`.then(
      () => done(),
      done,
    );
  }
}
