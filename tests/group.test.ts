import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import { signPermit } from "../server/auth";
import { Vault, vaultId, type Payload } from "../src/data/local/vault";
import {
  commandSchema,
  snapshotSchema,
  type Scope,
  type Snapshot,
} from "../src/domain/field";
import { groupPlan, selectIds } from "../src/domain/group";
import {
  canWrite,
  enqueue,
  prepareBatch,
  projection,
  synchronize,
  type Transport,
} from "../src/sync/field";
import {
  confirmedGroup,
  groupProblems,
  isGroup,
  subjects,
} from "../src/sync/group";
import { closeIssue } from "../src/sync/lot";
import {
  emptyFilter,
  filterProblem,
  matches,
  makePlan,
  selectableRows,
} from "../src/features/field/groupSelection";
import {
  weightIndex,
  weightSummary,
} from "../src/features/field/lotIndicators";
import { individualHistory } from "../src/features/field/profileData";
const id = () => crypto.randomUUID();
const scope: Scope = {
  actor_id: id(),
  property_id: id(),
  device_id: id(),
  access_revision: "1.1.1",
  owner: false,
  valid_until: Math.floor(Date.now() / 1000) + 86400,
  permissions: [
    "animals.read",
    "animals.offline",
    "lots.read",
    "lots.offline",
    "lots.create",
    "movements.create",
    "movements.read",
    "movements.offline",
    "identifications.read",
    "identifications.offline",
    "weights.read",
    "weights.offline",
  ],
};
const at = new Date(Date.now() - 10000).toISOString();
const start = new Date(Date.now() - 90000000).toISOString();
function sample(n = 6) {
  const animals = Array.from({ length: n }, (_, i) => ({
    id: id(),
    version: "3",
    sex: i % 2 ? "M" : "F",
    born_on: null,
  }));
  const lots = ["A", "B", "C", "D"].map((code, i) => ({
    id: id(),
    code,
    name: code,
    version: "1",
    opened_at: start,
    active: i !== 3,
  }));
  const moves = animals.map((a, i) => ({
    id: id(),
    animal_id: a.id,
    at: start,
    from_lot_id: null,
    to_lot_id: lots[i % 2].id,
    reason: "Entrada",
  }));
  const base = snapshotSchema.parse({
    seq: "20",
    animals,
    lots,
    moves,
    weights: animals
      .slice(0, 2)
      .map((a, i) => ({
        id: id(),
        animal_id: a.id,
        occurred_at: start,
        weight_kg: i ? "345.500" : "350.250",
      })),
  });
  const data: Payload = {
    base,
    permit: "",
    outbox: [],
    conflicts: [],
    lastSeen: 0,
  };
  const rows = selectableRows(base, scope);
  const plan = makePlan(rows, rows, lots[2], "Unificação", "Fazenda de teste");
  const entry = { kind: "group_move" as const, plan, at };
  return { data, base, rows, plan, entry };
}
it("congela um grupo de 2.000 UUIDs em um só comando e inclui resultados além da tela", () => {
  const { data, rows, entry } = sample(2000);
  const females = rows
    .filter((r) => matches(r, { ...emptyFilter, sex: "F" }))
    .map((r) => r.a.id);
  const ids = selectIds(new Set(), females, "replace");
  expect(ids.size).toBe(1000);
  expect(selectIds(ids, females, "add").size).toBe(1000);
  expect(selectIds(ids, females, "remove").size).toBe(0);
  const [op] = prepareBatch(data, scope, [entry]);
  expect(subjects(op)).toHaveLength(2000);
  expect(new TextEncoder().encode(JSON.stringify(op)).length).toBeLessThan(
    524288,
  );
  expect(commandSchema.parse(op)).toEqual(op);
  expect(data.outbox).toHaveLength(1);
  expect(projection(data)).toEqual(data.base);
});
it("busca identificações atuais e anteriores sem perder zeros, combina os filtros e respeita o escopo", () => {
  const { base } = sample();
  const animal = base.animals[0];
  Object.assign(animal, {
    date_precision: "approximate",
    approx_age_months: 16,
    age_reference_on: at.slice(0, 10),
  });
  const tags = ["ear_tag", "chip", "electronic", "alternative"] as const;
  for (const [i, kind] of tags.entries())
    base.tags.push({
      kind,
      value: ["BR01", "000021", "000E1", "EXT5"][i],
      animal_id: animal.id,
      since: start,
      until: i === 0 ? at : null,
    });
  base.records.push({
    animal_id: animal.id,
    at: start,
    action: "register",
    op_id: id(),
    version: "1",
    sex: "F",
    born_on: null,
    entered_on: start.slice(0, 10),
    exit_on: null,
    reason: null,
    category: "Novilha",
    phase: "Recria",
    origin: null,
    breed: null,
    sire: null,
    dam: null,
  });
  const rows = selectableRows(base, scope);
  for (const query of [animal.id, "br01", "000021", "000e1", "EXT5"])
    expect(
      rows.filter((r) =>
        matches(r, {
          ...emptyFilter,
          query,
          category: "Novilha",
          phase: "Recria",
          sex: "F",
          minAge: "16",
          maxAge: "16",
          minWeight: "350,25",
          maxWeight: "350,25",
        }),
      ),
    ).toHaveLength(1);
  expect(
    rows.filter((r) => matches(r, { ...emptyFilter, missing: "weight" })),
  ).toHaveLength(4);
  const restricted = selectableRows(base, {
    ...scope,
    permissions: scope.permissions.filter(
      (k) => !k.startsWith("identifications.") && !k.startsWith("weights."),
    ),
  });
  expect(
    restricted.some((r) => matches(r, { ...emptyFilter, query: "000E1" })),
  ).toBe(false);
  expect(restricted.every((r) => r.weight === null)).toBe(true);
  expect(
    filterProblem({ ...emptyFilter, minAge: "20", maxAge: "12" }),
  ).toBeTruthy();
  expect(filterProblem({ ...emptyFilter, minWeight: "ab" })).toBeTruthy();
});
it("distingue divisão, lote inteiro, unificação, retirada e cobertura incompleta sem peso fictício", () => {
  const { base, rows, plan } = sample();
  expect(plan.whole_lots).toHaveLength(2);
  const few = makePlan(rows, rows.slice(0, 1), null, "Retirada", "");
  expect(few.whole_lots).toEqual([]);
  expect(few.to_lot_id).toBeNull();
  const all = makePlan(
    rows,
    rows.filter((r) => r.a.lot?.code === "A"),
    base.lots[2],
    "Total",
    "",
  );
  expect(all.whole_lots).toEqual([base.lots[0].id]);
  expect(
    weightSummary(
      rows.map((r) => r.a),
      weightIndex(base.weights),
    ),
  ).toMatchObject({
    averageKg: 347.875,
    weighed: 2,
    missing: 4,
    estimatedKg: null,
  });
});
it("bloqueia duplicidade, motivo vazio, origem incorreta, destino igual, encerrado ou alterado e ficha inativa", () => {
  const { data, plan, base } = sample();
  const first = plan.members[0];
  for (const invalid of [
    { reason: " " },
    { notes: "x".repeat(241) },
    { members: [] },
    { members: [first, first] },
    { to_lot_id: first.from_lot_id },
  ])
    expect(groupPlan.safeParse({ ...plan, ...invalid }).success).toBe(false);
  expect(
    groupProblems(data, { ...plan, to_lot_id: base.lots[3].id }, at),
  ).not.toEqual([]);
  expect(groupProblems(data, { ...plan, to_version: "2" }, at)).not.toEqual([]);
  expect(groupProblems(data, plan, start)).not.toEqual([]);
  expect(
    groupProblems(data, plan, new Date(Date.now() + 100000).toISOString()),
  ).not.toEqual([]);
  expect(groupProblems(data, plan, at)).toEqual([]);
  base.animals[0].status = "closed";
  base.moves[1].to_lot_id = null;
  expect(groupProblems(data, plan, at).length).toBeGreaterThanOrEqual(2);
});
it("não libera a operação sem as permissões de animais, lotes e movimentos", () => {
  for (const right of [
    "animals.read",
    "animals.offline",
    "lots.read",
    "lots.offline",
    "movements.read",
    "movements.offline",
    "movements.create",
  ])
    expect(
      canWrite(
        { ...scope, permissions: scope.permissions.filter((r) => r !== right) },
        "group_move",
      ),
    ).toBe(false);
  expect(
    canWrite(
      {
        ...scope,
        permissions: scope.permissions.filter((r) => r !== "lots.create"),
      },
      "group_move",
    ),
  ).toBe(true);
});
it("reserva animais pendentes, protege o destino do encerramento e mantém o grupo na ficha", () => {
  const { data, base, entry } = sample();
  const [op] = prepareBatch(data, scope, [entry]);
  expect(() => prepareBatch(data, scope, [entry])).toThrow(/pendente/);
  expect(() =>
    prepareBatch(data, scope, [
      {
        kind: "movements",
        animal_id: base.animals[0].id,
        to_lot_id: null,
        reason: "Saída",
      },
    ]),
  ).toThrow(/coletiva/);
  expect(closeIssue(data, base.lots[2].id)).toMatch(/pendentes/);
  expect(
    individualHistory(base.animals[0].id, base, scope, data).some(
      (r) => r.status === "Pendente" && r.info.includes(op.op_id),
    ),
  ).toBe(true);
});
it("encadeia o cadastro de lote pendente pelo UUID, sem trocar pelo nome", () => {
  const { data, entry, plan } = sample();
  const [created] = prepareBatch(data, scope, [
    { kind: "lots", name: "Porteira", code: "P01" },
  ]);
  const [op] = prepareBatch(data, scope, [
    {
      ...entry,
      at: new Date().toISOString(),
      plan: { ...plan, to_lot_id: created.data.id },
    },
  ]);
  expect(op.depends_on).toBe(created.op_id);
  expect(projection(data).lots).toHaveLength(5);
});
it("cofre reaberto sem rede · preserva a fila antiga e rejeita resposta incompleta até o recibo e todos os vínculos", async () => {
  const { base, entry, plan } = sample();
  const keys = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const key = await vaultId(scope),
    phrase = id();
  let vault = await Vault.unlock(
    key,
    phrase,
    keys.publicKey,
    await signPermit(scope, keys.privateKey),
  );
  await vault.commit({ ...vault.read(), base });
  const old = await enqueue(vault, {
    kind: "lots",
    code: "T1",
    name: "Outra área",
  });
  const group = await enqueue(vault, entry);
  if (!isGroup(group)) throw Error();
  vault.lock();
  vault = await Vault.unlock(key, phrase, keys.publicKey);
  expect(vault.read().outbox).toStrictEqual([old, group]);
  const answer: Snapshot = structuredClone(base);
  answer.seq = "22";
  answer.lots.push({
    ...base.lots[0],
    id: old.data.id,
    name: "Outra área",
    code: "T1",
  });
  answer.groups = [
    {
      id: group.op_id,
      actor_id: scope.actor_id,
      size: 6,
      recorded_at: at,
      notes: plan.notes,
    },
  ];
  for (const a of answer.animals) a.version = "4";
  const remote: Transport = {
    push: async (op) => ({
      op_id: op.op_id,
      status: "applied",
      id: op.data.id,
      seq: op.op_id === group.op_id ? "22" : "21",
    }),
    pull: async () => answer,
  };
  const moves = plan.members.map((m) => ({
    id: group.op_id,
    at,
    actor_id: scope.actor_id,
    animal_id: m.animal_id,
    from_lot_id: m.from_lot_id,
    to_lot_id: plan.to_lot_id,
    reason: plan.reason,
  }));
  answer.moves.push(...moves.slice(1));
  await expect(synchronize(vault, remote)).rejects.toThrow(/integral/);
  expect(vault.read().outbox).toEqual([old, group]);
  answer.moves.push(moves[0]);
  expect(confirmedGroup(group, answer)).toBe(true);
  await synchronize(vault, remote);
  expect(vault.read().outbox).toHaveLength(0);
  expect(vault.read().base.moves).toHaveLength(12);
});
