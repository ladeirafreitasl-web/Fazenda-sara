import { herd, indicators, ageMonths } from "../src/features/field/herd";
import "fake-indexeddb/auto";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { call, identify, migrate, person, provision } from "./database";
import { Vault, vaultId } from "../src/data/local/vault";
import { signPermit } from "../server/auth";
import {
  scopeSchema,
  type Command,
  type Snapshot,
  type RecordInput,
} from "../src/domain/field";
import {
  enqueue,
  enqueueMany,
  projection,
  synchronize,
} from "../src/sync/field";

let db: PGlite;
const id = () => crypto.randomUUID();
const p = id(),
  q = id(),
  owner = person(),
  worker = person(),
  other = person();
const pair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign", "verify"],
);
const phrase = id();
const push = (op: Command) =>
  call(db, "api.push_field($1)", [JSON.stringify(op)]);
const remote = {
  push,
  pull: (property: string, rev: string) =>
    call(db, "api.animal_snapshot($1,$2)", [property, rev]),
};
async function prepare() {
  await identify(db, owner);
  const scope = scopeSchema.parse(await call(db, "api.access_scope($1)", [p]));
  const vault = await Vault.unlock(
    await vaultId(scope),
    phrase,
    pair.publicKey,
    await signPermit(scope, pair.privateKey),
  );
  await synchronize(vault, remote);
  return vault;
}
const today = new Date().toISOString().slice(0, 10);
const detail: RecordInput = {
  sex: "F",
  born_on: null,
  entered_on: today,
  exit_on: null,
  reason: null,
  breed: null,
  category: null,
  phase: "Cria",
  origin: null,
  sire: null,
  dam: null,
  tag: null,
};
beforeAll(async () => {
  db = await migrate();
  await provision(db, p, owner, true);
  await provision(db, q, other, true);
  await provision(db, p, worker);
}, 30000);
afterAll(async () => {
  await db?.close();
});
it("configura a propriedade com revisão, nega troca de titular e isola o cadastro", async () => {
  await identify(db, owner);
  const farm = {
    location: "",
    managers: "",
    production: "",
    notes: "",
    area: "12.5",
    productive: "10",
    capacity: "",
    units: [{ kind: "Pasto", area: "8", name: "Teste", capacity: "10" }],
    documents: ["Referência de teste"],
  };
  const save = (f: object, expected = "0") =>
    call(db, "api.save_farm($1,$2,$3,$4)", [
      p,
      expected,
      "Teste",
      JSON.stringify(f),
    ]);
  await expect(save({ ...farm, productive: "14" })).rejects.toThrow();
  await expect(save({ ...farm, owner: worker.user })).rejects.toThrow();
  expect(await save(farm)).toBe("1");
  await expect(save(farm)).rejects.toMatchObject({ code: "40001" });
  expect(await call(db, "api.farm($1)", [p])).toMatchObject({
    version: "1",
    detail: farm,
  });
  await identify(db, owner, "aal1");
  await expect(save(farm, "1")).rejects.toMatchObject({ code: "42501" });
  await identify(db, other);
  await expect(call(db, "api.farm($1)", [p])).rejects.toMatchObject({
    code: "42501",
  });
});
it("preserva cadastro coletivo, edição, histórico e baixa, inclusive após perda de resposta", async () => {
  const v = await prepare();
  const a = {
    kind: "register" as const,
    detail: { ...detail, tag: "TESTE-1" },
  };
  await expect(enqueueMany(v, [a, a])).rejects.toThrow();
  expect(v.read().outbox).toHaveLength(0);
  const [one] = await enqueueMany(v, [
    a,
    { kind: "register", detail: { ...detail, tag: "TESTE-2" } },
  ]);
  const animal_id = one.data.id;
  await enqueue(v, {
    kind: "edit",
    animal_id,
    detail: { ...detail, tag: "TESTE-3", phase: "Recria" },
  });
  expect(projection(v.read()).records).toHaveLength(3);
  expect(indicators(v.read().base).total).toBe(0);
  const r = await push(one);
  expect(r).toMatchObject({ status: "applied" });
  expect(await push(one)).toEqual(r);
  await synchronize(v, remote);
  expect(v.read().conflicts).toEqual([]);
  expect(
    v.read().base.tags.filter((t) => t.animal_id === animal_id),
  ).toHaveLength(2);
  const edited = herd(v.read().base).find((a) => a.id === animal_id);
  expect(edited?.label).toBe("TESTE-3");
  expect(edited?.search).toContain("teste-1");
  expect(indicators(v.read().base)).toMatchObject({
    total: 2,
    active: 2,
    entries: 2,
    exits: 0,
  });
  await enqueue(v, {
    kind: "exit",
    animal_id,
    detail: { ...detail, phase: "Recria", exit_on: today, reason: "Teste" },
  });
  await synchronize(v, remote);
  expect(v.read().base.animals.find((a) => a.id === animal_id)?.status).toBe(
    "closed",
  );
  expect(indicators(v.read().base)).toMatchObject({
    total: 2,
    active: 1,
    entries: 2,
    exits: 1,
    phases: [["Cria", 1]],
  });
  expect(
    v.read().base.tags.filter((t) => t.animal_id === animal_id && !t.until),
  ).toHaveLength(0);
  await expect(
    enqueue(v, { kind: "weights", animal_id, weight_kg: "50" }),
  ).rejects.toThrow();
});
it("nega ciclo genealógico, vínculo cruzado e edição por leitor", async () => {
  const v = await prepare();
  const mother = await enqueue(v, { kind: "register", detail });
  const calf = await enqueue(v, {
    kind: "register",
    detail: { ...detail, dam: mother.data.id },
  });
  await synchronize(v, remote);
  const bad = await enqueue(v, {
    kind: "edit",
    animal_id: mother.data.id,
    detail: { ...detail, dam: calf.data.id },
  });
  expect(await push(bad)).toMatchObject({ status: "conflict" });
  await identify(db, other);
  await expect(push(bad)).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner);
  await call(db, "api.set_member($1,$2,$3,true,$4)", [
    p,
    worker.member,
    "1",
    ["animals.read", "animals.offline"],
  ]);
  await identify(db, worker);
  await expect(
    push({
      ...bad,
      op_id: id(),
      actor_id: worker.user,
      device_id: worker.device,
      access_revision: "1.2.1",
    }),
  ).rejects.toMatchObject({ code: "42501" });
  expect(await remote.pull(p, "1.2.1")).toMatchObject({
    tags: [],
    lots: [],
    moves: [],
  });
});
it("o lote atual vem das movimentações confirmadas", async () => {
  const v = await prepare();
  const animal_id = (await enqueue(v, { kind: "register", detail })).data.id;
  const lot = await enqueue(v, {
    kind: "lots",
    code: "L-1",
    name: "Lote de teste",
  });
  await enqueue(v, {
    kind: "movements",
    animal_id,
    to_lot_id: lot.data.id,
    reason: "Entrada",
  });
  await synchronize(v, remote);
  expect(v.read().base.moves[0]?.to_lot_id).toBe(lot.data.id);
  await expect(
    enqueue(v, {
      kind: "exit",
      animal_id,
      detail: { ...detail, exit_on: today, reason: "Teste" },
    }),
  ).rejects.toThrow();
});
it("não transforma uma baixa em edição e preserva ficha e brinco ao rejeitar a transação", async () => {
  const v = await prepare();
  const animal_id = (
    await enqueue(v, {
      kind: "register",
      detail: { ...detail, tag: "ORIGINAL" },
    })
  ).data.id;
  await synchronize(v, remote);
  const command = await enqueue(v, {
    kind: "exit",
    animal_id,
    detail: { ...detail, sex: "M", reason: "Teste", exit_on: today },
  });
  expect(await push(command)).toMatchObject({ status: "conflict" });
  const confirmed = await call<{
    animals: { id: string; sex: string; status: string }[];
    tags: { value: string; until: string | null }[];
  }>(db, "api.herd_snapshot($1,$2)", [p, "1.1.1"]);
  expect(confirmed?.animals.find((a) => a.id === animal_id)).toMatchObject({
    status: "active",
    sex: "F",
  });
  expect(confirmed?.tags.find((t) => t.value === "ORIGINAL")?.until).toBeNull();
  await synchronize(v, remote);
  expect(
    v.read().conflicts.some((c) => c.command.op_id === command.op_id),
  ).toBe(true);
});
it("valida concessões específicas de identificação e de saída mesmo em RPC direto", async () => {
  const v = await prepare();
  const actor = person();
  await provision(db, p, actor);
  await identify(db, owner);
  await call(db, "api.set_member($1,$2,$3,true,$4)", [
    p,
    actor.member,
    "1",
    ["animals.read", "animals.offline", "animals.create", "animals.edit"],
  ]);
  const create = await enqueue(v, {
    kind: "register",
    detail: { ...detail, tag: "TESTE-TRAVA" },
  });
  const changed = {
    ...create,
    actor_id: actor.user,
    device_id: actor.device,
    access_revision: "1.2.1",
  };
  await identify(db, actor);
  await expect(push(changed)).rejects.toMatchObject({ code: "42501" });
  await expect(
    push({
      ...changed,
      kind: "lots",
      data: { id: id(), code: "L2", name: "Teste" },
    }),
  ).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner);
  await synchronize(v, remote);
  const close = await enqueue(v, {
    kind: "exit",
    animal_id: create.data.id,
    detail: { ...detail, exit_on: today, reason: "Teste" },
  });
  await identify(db, actor);
  await expect(
    push({
      ...close,
      actor_id: actor.user,
      device_id: actor.device,
      access_revision: "1.2.1",
    }),
  ).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner);
  await synchronize(v, remote);
  expect(
    v
      .read()
      .base.tags.filter((t) => t.value === "TESTE-TRAVA" && t.until === null),
  ).toHaveLength(0);
});

it("calcula a idade em meses completos sem inferir nascimento ausente", () => {
  expect(ageMonths(null)).toBeNull();
  expect(ageMonths("2024-05-06", "2025-05-05")).toBe(11);
  expect(ageMonths("2024-05-06", "2025-05-06")).toBe(12);
});

it("identificações em cadeia com reabertura do cofre, principal, perda, dano e reserva histórica", async () => {
  const v = await prepare();
  const created = await enqueue(v, { kind: "register", detail });
  const animal_id = created.data.id;
  const assignment = {
    kind: "identifications",
    animal_id,
    action: "assign",
    previous: null,
  } as const;
  const chip = await enqueue(v, {
    ...assignment,
    type: "chip",
    value: "001-A",
  });
  await enqueue(v, { ...assignment, type: "electronic", value: "BOTAO-2" });
  await enqueue(v, { ...assignment, type: "alternative", value: "TAT-3" });
  await enqueue(v, { ...assignment, type: "ear_tag", value: "NOVO" });
  await enqueue(v, {
    ...assignment,
    type: "chip",
    action: "primary",
    previous: "001-A",
    value: null,
  });
  await enqueue(v, {
    ...assignment,
    type: "chip",
    action: "replace",
    previous: "001-A",
    value: "00-B",
  });
  await enqueue(v, {
    ...assignment,
    type: "electronic",
    action: "lost",
    previous: "BOTAO-2",
    value: null,
  });
  await enqueue(v, {
    ...assignment,
    type: "ear_tag",
    action: "damaged",
    previous: "NOVO",
    value: null,
  });
  await expect(
    enqueue(v, { ...assignment, type: "electronic", value: "001-A" }),
  ).rejects.toThrow(/histórico/);
  const local = await Vault.unlock(
    await vaultId(v.scope),
    phrase,
    pair.publicKey,
  );
  expect(local.read().outbox).toHaveLength(9);
  expect(
    herd(projection(local.read())).find((a) => a.id === animal_id)?.label,
  ).toBe("00-B");
  expect(await push(created)).toMatchObject({ status: "applied" });
  const first = await push(chip);
  expect(first).toMatchObject({ status: "applied" });
  expect(await push(chip)).toEqual(first);
  await synchronize(local, remote);
  const { base, conflicts, outbox } = local.read();
  expect(
    conflicts.filter(
      (c) =>
        "animal_id" in c.command.data && c.command.data.animal_id === animal_id,
    ),
  ).toHaveLength(0);
  expect(outbox).toHaveLength(0);
  expect(
    base.identity_events?.filter((e) => e.animal_id === animal_id),
  ).toHaveLength(8);
  const a = herd(base).find((a) => a.id === animal_id);
  expect(a).toMatchObject({ id: animal_id, version: "9", label: "00-B" });
  expect(a?.tag).toBeUndefined();
  expect(a?.search).toContain("001-a");
  expect(
    base.tags.filter((t) => t.animal_id === animal_id && !t.until),
  ).toHaveLength(2);
  expect(base.identity_events?.at(-1)?.actor_id).toBe(owner.user);
  // Outra intenção, fora da validação do formulário e sem reusar o recibo.
  const duplicate = {
    ...created,
    op_id: id(),
    data: { ...created.data, id: id(), tag: "001-A" },
  } as Command;
  expect(await push(duplicate)).toMatchObject({ status: "conflict" });
  const reader = person();
  await provision(db, p, reader);
  await identify(db, owner);
  await call(db, "api.set_member($1,$2,'1',true,$3)", [
    p,
    reader.member,
    ["animals.read", "animals.offline"],
  ]);
  await identify(db, reader);
  const copy = await call<Snapshot>(db, "api.animal_snapshot($1,$2)", [
    p,
    "1.2.1",
  ]);
  expect(copy?.tags).toEqual([]);
  expect(copy?.identity_events).toEqual([]);
  expect(copy?.records.some((r) => r.actor_id)).toBe(false);
  await expect(
    push({
      ...chip,
      op_id: id(),
      actor_id: reader.user,
      device_id: reader.device,
      access_revision: "1.2.1",
    }),
  ).rejects.toMatchObject({ code: "42501" });
  await identify(db, other);
  await expect(remote.pull(p, "1.1.1")).rejects.toMatchObject({
    code: "42501",
  });
}, 30000);
