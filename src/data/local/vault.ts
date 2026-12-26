import { openDB, type DBSchema } from "idb";
import { jwtVerify } from "jose";
import { z } from "zod";
import {
  canStore,
  commandSchema,
  reviewSchema,
  permitAudience,
  permitIssuer,
  permitKeyId,
  scopeSchema,
  snapshotSchema,
  type Scope,
} from "../../domain/field";

const payload = z.strictObject({
  permit: z.string(),
  base: snapshotSchema,
  outbox: z.array(commandSchema),
  conflicts: z.array(
    z.strictObject({
      command: commandSchema,
      reason: z.string(),
      blocker: z.uuid().optional(),
    }),
  ),
  lastSeen: z.number(),
  lastSync: z.number().optional(),
  confirmed: z.number().int().nonnegative().optional(),
  receiptRevision: z.string().optional(),
  recent: z
    .array(
      z.strictObject({
        op: z.uuid(),
        kind: z.string(),
        seq: z.string(),
        at: z.string(),
      }),
    )
    .max(50)
    .optional(),
  reviews: z.array(reviewSchema).optional(),
});
export class PreviousAccess extends Error {}
export type Payload = z.infer<typeof payload>;
interface Row {
  revision: number;
  salt: Uint8Array<ArrayBuffer>;
  wrapped: ArrayBuffer;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: ArrayBuffer;
  blocked: boolean;
}
interface FieldDb extends DBSchema {
  vaults: { key: string; value: Row };
}
const bytes = (value: string) => new TextEncoder().encode(value);
const random = (length: number) =>
  crypto.getRandomValues(new Uint8Array(length));
const open = () =>
  openDB<FieldDb>("vda-field", 1, {
    upgrade(db) {
      db.createObjectStore("vaults");
    },
  });
export async function localIds() {
  const db = await open();
  try {
    return await db.getAllKeys("vaults");
  } finally {
    db.close();
  }
}
export async function blockLocal(id: string) {
  const db = await open();
  try {
    const tx = db.transaction("vaults", "readwrite");
    const row = await tx.store.get(id);
    if (row) await tx.store.put({ ...row, blocked: true }, id);
    await tx.done;
  } finally {
    db.close();
  }
}
export async function vaultId(
  scope: Pick<Scope, "actor_id" | "property_id" | "device_id">,
) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    bytes([scope.actor_id, scope.property_id, scope.device_id].join("/")),
  );
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export async function verifyPermit(permit: string, publicKey: CryptoKey) {
  const { payload, protectedHeader } = await jwtVerify(permit, publicKey, {
    issuer: permitIssuer,
    audience: permitAudience,
    algorithms: ["ES256"],
    maxTokenAge: "24h",
    requiredClaims: ["iat", "exp"],
    typ: "JWT",
  });
  const scope = scopeSchema.parse(payload.scope);
  if (
    protectedHeader.kid !== permitKeyId ||
    !payload.exp ||
    payload.exp > scope.valid_until ||
    !canStore(scope, "animals")
  )
    throw Error("Autorização inválida");
  return {
    scope,
    expires: payload.exp * 1000,
    timeZone:
      typeof payload.timeZone === "string" ? payload.timeZone : undefined,
  };
}
async function wrappingKey(phrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (phrase.trim().length < 16) throw Error("Frase curta");
  const base = await crypto.subtle.importKey(
    "raw",
    bytes(phrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    base,
    { name: "AES-KW", length: 256 },
    false,
    ["unwrapKey", "wrapKey"],
  );
}
function params(id: string, revision: number, iv: Uint8Array<ArrayBuffer>) {
  return {
    name: "AES-GCM",
    iv,
    additionalData: bytes("vda:1:vaults:" + id + ":" + revision),
  };
}

// A cifra acontece antes da transação IDB. O teste de revisão impede perda entre abas.
export class Vault {
  private closed = false;
  private renewal = false;
  get revision() {
    return this.header.revision;
  }
  private constructor(
    readonly id: string,
    private key: CryptoKey,
    private header: Pick<Row, "revision" | "salt" | "wrapped">,
    private data: Payload,
    readonly scope: Scope,
    readonly expires: number,
    readonly timeZone?: string,
  ) {}
  static async unlock(
    id: string,
    phrase: string,
    publicKey: CryptoKey,
    renewal?: string,
  ) {
    const db = await open();
    const row = await db.get("vaults", id).finally(() => db.close());
    if (!row && !renewal) throw Error("Sem cópia local");
    if (row?.blocked && !renewal) throw Error("Acesso suspenso");
    const salt = row?.salt ?? random(16);
    const wrapper = await wrappingKey(phrase, salt);
    const wrapped =
      row?.wrapped ??
      (await crypto.subtle.wrapKey(
        "raw",
        await crypto.subtle.generateKey(
          { name: "AES-GCM", length: 256 },
          true,
          ["encrypt", "decrypt"],
        ),
        wrapper,
        "AES-KW",
      ));
    const key = await crypto.subtle.unwrapKey(
      "raw",
      wrapped,
      wrapper,
      "AES-KW",
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    );
    const saved = row
      ? payload.parse(
          JSON.parse(
            new TextDecoder().decode(
              await crypto.subtle.decrypt(
                params(id, row.revision, row.iv),
                key,
                row.ciphertext,
              ),
            ),
          ),
        )
      : undefined;
    const permit = renewal ?? saved?.permit;
    if (!permit) throw Error("Sem autorização");
    const { scope, expires, timeZone } = await verifyPermit(permit, publicKey);
    if ((await vaultId(scope)) !== id) throw Error("Cofre de outro acesso");
    if (saved && !renewal && Date.now() < saved.lastSeen - 60000)
      throw Error("Confira o relógio");
    const clean: Payload = {
      permit,
      base: snapshotSchema.parse({ seq: "0", animals: [], weights: [] }),
      outbox: [],
      conflicts: [],
      lastSeen: Date.now(),
    };
    const data = saved ?? clean;
    // Renovação exige novo pull antes de exibir a base anterior. Nunca reatribuir pendências.
    if (renewal) {
      data.permit = permit;
      data.reviews = [];
      if (data.receiptRevision !== scope.access_revision) {
        data.confirmed = 0;
        data.recent = [];
        data.lastSync = undefined;
      }

      data.base = { ...clean.base, seq: data.base.seq };
      data.lastSeen = Date.now();
    }
    const vault = new Vault(
      id,
      key,
      { salt, wrapped, revision: row?.revision ?? 0 },
      data,
      scope,
      expires,
      timeZone,
    );
    vault.renewal = !!renewal;
    if (
      data.outbox.some((op) => op.access_revision !== scope.access_revision) ||
      data.conflicts.some(
        (c) => c.command.access_revision !== scope.access_revision,
      )
    ) {
      await vault.quarantine();
      throw new PreviousAccess("Pendências de acesso anterior");
    }
    return vault;
  }
  read() {
    if (
      this.closed ||
      Date.now() >= this.expires ||
      Date.now() < this.data.lastSeen - 60000
    )
      throw Error("Cofre bloqueado");
    return structuredClone(this.data);
  }
  async commit(
    next: Payload,
    blocked = false,
    previous = this.header.revision,
  ) {
    if (!blocked) this.read();

    const revision = previous + 1;
    const iv = random(12);
    const checked = payload.parse({ ...next, lastSeen: Date.now() });
    const ciphertext = await crypto.subtle.encrypt(
      params(this.id, revision, iv),
      this.key,
      bytes(JSON.stringify(checked)),
    );
    const db = await open();
    try {
      const tx = db.transaction("vaults", "readwrite", {
        durability: "strict",
      });
      const row = await tx.store.get(this.id);
      if (
        (row?.revision ?? 0) !== previous ||
        this.closed ||
        (row?.blocked && !this.renewal && !blocked)
      )
        throw Error("Outra aba alterou o cofre");
      await tx.store.put(
        { ...this.header, revision, iv, ciphertext, blocked },
        this.id,
      );
      await tx.done;
      this.header.revision = revision;
      this.renewal = false;
      this.data = checked;
    } finally {
      db.close();
    }
  }
  async quarantine() {
    try {
      await this.commit(
        {
          ...this.data,
          reviews: [],
          recent: [],
          base: snapshotSchema.parse({ seq: "0", animals: [], weights: [] }),
        },
        true,
      );
    } finally {
      this.lock();
    }
  }
  lock() {
    this.closed = true;
  }
}
