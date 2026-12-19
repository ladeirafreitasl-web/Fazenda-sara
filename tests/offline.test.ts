import "fake-indexeddb/auto";
import { openDB } from "idb";
import { afterAll, beforeAll, it, expect } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { call, migrate, identify, person, provision } from "./database";
import { signPermit } from "../server/auth";
import { scopeSchema, type Command } from "../src/domain/field";
import { Vault, vaultId, verifyPermit } from "../src/data/local/vault";
import {
  synchronize,
  enqueue,
  projection,
  AccessDenied,
} from "../src/sync/field";

let db: PGlite;
const p = crypto.randomUUID();
const owner = person();
const pair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign", "verify"],
);
const phrase = crypto.randomUUID();
const remote = {
  push: (op: Command) => call(db, "api.push_command($1)", [JSON.stringify(op)]),
  pull: (id: string, rev: string) =>
    call(db, "api.field_snapshot($1,$2)", [id, rev]),
};
async function prepare() {
  const scope = scopeSchema.parse(await call(db, "api.access_scope($1)", [p]));
  const id = await vaultId(scope);
  const permit = await signPermit(scope, pair.privateKey);
  const vault = await Vault.unlock(id, phrase, pair.publicKey, permit);
  await synchronize(vault, remote);
  return { vault, id, permit };
}
beforeAll(async () => {
  db = await migrate();
  await provision(db, p, owner, true);
  await identify(db, owner);
}, 30000);
afterAll(async () => {
  await db?.close();
});

it("só libera cópia por assinatura, prazo, escopo e frase corretos", async () => {
  const { id, vault, permit } = await prepare();
  const scope = vault.scope;
  await expect(
    verifyPermit(
      await signPermit({ ...scope, valid_until: 1 }, pair.privateKey),
      pair.publicKey,
    ),
  ).rejects.toThrow();
  await expect(verifyPermit(permit + "x", pair.publicKey)).rejects.toThrow();
  await expect(
    Vault.unlock(id, crypto.randomUUID(), pair.publicKey),
  ).rejects.toThrow();
  await expect(
    Vault.unlock(
      id,
      phrase,
      pair.publicKey,
      await signPermit(
        { ...scope, actor_id: crypto.randomUUID() },
        pair.privateKey,
      ),
    ),
  ).rejects.toThrow();
  const stale = await Vault.unlock(id, phrase, pair.publicKey);
  await vault.commit(vault.read());
  await expect(stale.commit(stale.read())).rejects.toThrow(/aba/);
});
it("perda de resposta após commit, reinício, conferência do recibo e reenvio sem duplicação", async () => {
  const { id, vault } = await prepare();
  const animal = await enqueue(vault, {
    kind: "animals",
    sex: "M",
    born_on: null,
  });
  const record = {
    kind: "weights" as const,
    animal_id: animal.data.id,
    weight_kg: "300,125",
  };
  const weight = await enqueue(vault, record);
  await expect(enqueue(vault, record)).rejects.toThrow();
  expect(weight.depends_on).toBe(animal.op_id);
  expect(projection(vault.read()).animals[0].version).toBe("2");
  const local = await openDB("vda-field");
  const stored = await local.get("vaults", id);
  local.close();
  expect(JSON.stringify(stored)).not.toContain(animal.data.id);
  expect(new TextDecoder().decode(stored.ciphertext)).not.toContain("300.125");
  await expect(
    synchronize(vault, {
      ...remote,
      push: async (op) => {
        await remote.push(op);
        throw Error("sem sinal");
      },
    }),
  ).rejects.toThrow("sem sinal");
  vault.lock();
  const retry = await Vault.unlock(id, phrase, pair.publicKey);
  expect(retry.read().outbox).toEqual([animal, weight]);
  await expect(
    synchronize(retry, {
      ...remote,
      pull: async () => ({ seq: "0", animals: [], weights: [] }),
    }),
  ).rejects.toThrow();
  expect(retry.read().outbox).toHaveLength(2);
  await synchronize(retry, remote);
  expect(retry.read().outbox).toHaveLength(0);
  expect(retry.read().base.weights[0]).toMatchObject({
    id: weight.data.id,
    weight_kg: "300.125",
  });
  expect(await call(db, "count(*)::int from core.animals")).toBe(1);
  expect(await call(db, "count(*)::int from core.weights")).toBe(1);
});
it("isola versão divergente e sua dependência, sem sobrescrever o fato remoto", async () => {
  const { vault } = await prepare();
  const animal_id = vault.read().base.animals[0].id;
  const first = await enqueue(vault, {
    kind: "weights",
    animal_id,
    weight_kg: "317",
  });
  await enqueue(vault, { kind: "weights", animal_id, weight_kg: "318" });
  if (first.kind !== "weights") throw Error();
  await remote.push({
    ...first,
    op_id: crypto.randomUUID(),
    data: { ...first.data, id: crypto.randomUUID() },
  });
  await synchronize(vault, remote);
  expect(vault.read().conflicts.map((c) => c.reason)).toEqual([
    "version",
    "dependency",
  ]);
  expect(vault.read().base.weights.length).toBe(2);
});
it("bloqueia o cofre e mantém pendências isoladas ao perder acesso", async () => {
  const { id, vault } = await prepare();
  await enqueue(vault, { kind: "animals", sex: "F", born_on: null });
  await expect(
    synchronize(vault, {
      ...remote,
      push: async () => {
        throw new AccessDenied();
      },
    }),
  ).rejects.toThrow();
  expect(() => vault.read()).toThrow();
  await expect(Vault.unlock(id, phrase, pair.publicKey)).rejects.toThrow();
});
