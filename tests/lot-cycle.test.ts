import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { migrate, person, provision, identify, call } from "./database";
import { signPermit } from "../server/auth";
import { Vault, vaultId, type Payload } from "../src/data/local/vault";
import {
  scopeSchema,
  snapshotSchema,
  commandSchema,
  type Scope,
  type Command,
} from "../src/domain/field";
import {
  lotChange,
  lotIssue,
  lotValues,
  type Lot,
  type LotChange,
} from "../src/domain/lot";
import {
  enqueue,
  prepareBatch,
  projection,
  synchronize,
  type Transport,
} from "../src/sync/field";
import { canChange, closeIssue, blockedLot } from "../src/sync/lot";
import { lotPeriods } from "../src/features/field/lotPeriods";
import { lotReport } from "../src/features/field/lotIndicators";
import { performanceFor } from "../src/features/field/profileData";
const id = () => crypto.randomUUID();
const lot: Lot = {
  id: id(),
  name: "Ipê",
  code: "I1",
  active: true,
  version: "1",
};
const detail = {
  ...lotValues(lot),
  name: "Ipê Norte",
  phase: "Recria" as const,
  category: "Novilhas",
  description: "Grupo norte",
  purpose: "Acompanhamento",
  notes: "Revisado",
};
const edit: LotChange = {
  id: lot.id,
  base_version: "1",
  action: "edit",
  detail,
};
const close: LotChange = {
  id: lot.id,
  base_version: "1",
  action: "close",
  confirmed: true,
  reason: "Fim do ciclo",
};
const scope: Scope = {
  property_id: id(),
  actor_id: id(),
  device_id: id(),
  owner: false,
  access_revision: "1.1.1",
  valid_until: Date.now(),
  permissions: [
    "animals.read",
    "animals.offline",
    "lots.read",
    "lots.offline",
    "lots.create",
    "lots.edit",
    "lots.close",
    "lots.reopen",
    "weights.read",
    "weights.offline",
    "movements.read",
    "movements.offline",
    "movements.create",
  ],
};
const animal = id();
const state = (): Payload => ({
  base: snapshotSchema.parse({
    animals: [{ id: animal, version: "1", sex: "F", born_on: null }],
    lots: [lot],
    weights: [],
    seq: "1",
  }),
  outbox: [],
  conflicts: [],
  permit: "",
  lastSeen: 0,
});
it("rejeita campos inválidos, comando sem confirmação e troca de chaves", () => {
  for (const patch of [
    { name: " " },
    { phase: "Desmama" },
    { purpose: "a".repeat(81) },
    { notes: "a".repeat(241) },
    { category: "" },
    { code: "OUTRO" },
    { id: id() },
  ])
    expect(
      lotChange.safeParse({ ...edit, detail: { ...detail, ...patch } }).success,
    ).toBe(false);
  for (const action of ["close", "reopen"])
    for (const patch of [
      { reason: "" },
      { reason: " " },
      { confirmed: false },
      { confirmed: undefined },
      { detail },
    ])
      expect(lotChange.safeParse({ ...close, action, ...patch }).success).toBe(
        false,
      );
  expect(lotChange.parse(edit)).toEqual(edit);
});
it("mantém UUID e código, impede nome ativo repetido e requer correção antes da reativação", () => {
  const other = { ...lot, id: id(), code: "I2", name: "IPÊ   NORTE" };
  expect(lotIssue(lot, edit, [lot, other])).toMatch(/Nome em uso/);
  expect(
    lotIssue(lot, edit, [lot, { ...other, active: false }]),
  ).toBeUndefined();
  expect(
    lotIssue({ ...lot, active: false }, { ...close, action: "reopen" }, [
      { ...other, name: "ipÊ" },
    ]),
  ).toMatch(/Nome em uso/);
  expect(lotIssue(lot, { ...edit, base_version: "2" }, [lot])).toMatch(
    /Atualize/,
  );
  expect(lotIssue(lot, { ...edit, detail: lotValues(lot) }, [lot])).toMatch(
    /Altere/,
  );
  expect(() =>
    prepareBatch(state(), scope, [{ kind: "lots", name: "Outro", code: "I1" }]),
  ).toThrow(/Código/);
});
it("separa permissões de criar, editar, encerrar e reativar", () => {
  const restricted = (...without: string[]) => ({
    ...scope,
    permissions: scope.permissions.filter((k) => !without.includes(k)),
  });
  for (const act of ["edit", "close", "reopen"] as const) {
    expect(canChange(restricted("lots." + act), act)).toBe(false);
    expect(canChange(restricted("lots.create"), act)).toBe(true);
    expect(canChange(restricted("lots.offline"), act)).toBe(false);
    expect(canChange(restricted("animals.read"), act)).toBe(false);
  }
  expect(canChange(restricted("movements.read"), "close")).toBe(false);
  expect(canChange(restricted("movements.read"), "edit")).toBe(true);
});
it("aceita a cópia e o comando de criação antigos sem inventar versão nem reescrever a operação", () => {
  const data = state();
  delete data.base.lots[0].version;
  const [original] = prepareBatch(data, scope, [
    { kind: "lots", code: "T2", name: "Reserva" },
  ]);
  expect(commandSchema.parse(original)).toStrictEqual(original);
  expect(projection(data).lots).toHaveLength(2);
  expect(blockedLot(data, data.base.lots[0])).toMatch(/Sincronize/);
  expect(() =>
    prepareBatch(data, scope, [{ kind: "lot_change", data: edit }]),
  ).toThrow(/versão confirmada/);
  expect(data.outbox).toEqual([original]);
});
it("não antecipa o resultado de uma edição nem permite empilhar mudanças no mesmo lote", () => {
  const data = state();
  prepareBatch(data, scope, [{ kind: "lot_change", data: edit }]);
  expect(projection(data)).toStrictEqual(data.base);
  expect(() =>
    prepareBatch(data, scope, [
      { kind: "lots", code: "B2", name: "IPÊ NORTE" },
    ]),
  ).toThrow(/Nome/);
  expect(() =>
    prepareBatch(data, scope, [{ kind: "lot_change", data: close }]),
  ).toThrow(/pendente/);
  expect(data.base.animals).toStrictEqual(state().base.animals);
});
it("bloqueia fechamento com entrada pendente e impede ingresso em lote com fechamento pendente", () => {
  const move = {
    kind: "movements" as const,
    animal_id: animal,
    to_lot_id: lot.id,
    reason: "Entrada",
  };
  const a = state(),
    b = state();
  prepareBatch(a, scope, [move]);
  expect(closeIssue(a, lot.id)).toMatch(/pendentes/);
  expect(() =>
    prepareBatch(a, scope, [{ kind: "lot_change", data: close }]),
  ).toThrow(/pendentes/);
  prepareBatch(b, scope, [{ kind: "lot_change", data: close }]);
  expect(() => prepareBatch(b, scope, [move])).toThrow(/destino/);
  expect(projection(b).lots[0].active).toBe(true);
});
it("separa passagens e pesos na fronteira de saída e exclui lotes encerrados dos indicadores atuais", () => {
  const base = state().base;
  base.lots[0].active = false;
  const time = (day: number) => new Date(Date.UTC(2025, 1, day)).toISOString();
  base.moves = [1, 5, 8, 12].map((n, i) => ({
    id: id(),
    animal_id: animal,
    reason: "Manejo",
    at: time(n),
    from_lot_id: i % 2 ? lot.id : null,
    to_lot_id: i % 2 ? null : lot.id,
  }));
  base.weights = [1, 3, 5, 7, 8, 10, 12].map((d, i) => ({
    id: id(),
    animal_id: animal,
    occurred_at: time(d),
    weight_kg: String(300 + i),
  }));
  const stays = lotPeriods(base, lot.id, scope);
  expect(stays.map((s) => s.readings.map((w) => w.weight_kg))).toEqual([
    ["304", "305"],
    ["300", "301"],
  ]);
  expect(performanceFor(stays[0].readings, animal).gain).toBe(0.5);
  expect(lotReport(base, scope)?.lots.has(lot.id)).toBe(false);
  expect(
    lotPeriods(base, lot.id, {
      ...scope,
      permissions: scope.permissions.filter((p) => p !== "weights.read"),
    })[0].readings,
  ).toEqual([]);
  expect(lotPeriods(base, lot.id, { ...scope, permissions: [] })).toEqual([]);
});
it("PGlite · fila cifrada reaberta, recibo perdido, cópia incompleta, isolamento e histórico de conflitos", async () => {
  const db = await migrate();
  try {
    const p = id(),
      other = id(),
      owner = person(),
      outsider = person(),
      reader = person();
    await provision(db, p, owner, true);
    await provision(db, p, reader);
    await provision(db, other, outsider, true);
    await identify(db, owner);
    await call(db, "api.set_member($1,$2,'1',true,$3)", [
      p,
      reader.member,
      [
        "animals.read",
        "animals.offline",
        "lots.read",
        "lots.offline",
        "lots.create",
      ],
    ]);
    const access = scopeSchema.parse(
      await call(db, "api.access_scope($1)", [p]),
    );
    const key = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    const phrase = id(),
      name = await vaultId(access);
    let vault = await Vault.unlock(
      name,
      phrase,
      key.publicKey,
      await signPermit(access, key.privateKey),
    );
    const remote: Transport = {
      push: (op) => call(db, "api.push_field($1)", [JSON.stringify(op)]),
      pull: (p, rev) => call(db, "api.herd_with_lots($1,$2)", [p, rev]),
      report: (op, b) =>
        call(db, "api.file_conflict($1,$2)", [JSON.stringify(op), b]),
      reviews: (p, rev) => call(db, "api.field_reviews($1,$2)", [p, rev]),
    };
    await synchronize(vault, remote);
    const created = await enqueue(vault, {
      kind: "lots",
      code: lot.code,
      name: lot.name,
    });
    await synchronize(vault, remote);
    const ref = created.data.id;
    const cmd = await enqueue(vault, {
      kind: "lot_change",
      data: { ...edit, id: ref },
    });
    vault = await Vault.unlock(name, phrase, key.publicKey);
    expect(vault.read().outbox).toEqual([cmd]);
    await expect(
      synchronize(vault, {
        ...remote,
        push: async (op) => {
          await remote.push(op);
          throw Error("Sem resposta");
        },
      }),
    ).rejects.toThrow("Sem resposta");
    await expect(
      synchronize(vault, {
        ...remote,
        pull: async (p, r) => ({
          ...snapshotSchema.parse(await remote.pull(p, r)),
          lot_events: [],
        }),
      }),
    ).rejects.toThrow(/sem confirmação/);
    await expect(
      synchronize(vault, {
        ...remote,
        pull: async (p, r) => {
          const snapshot = snapshotSchema.parse(await remote.pull(p, r));
          snapshot.lots[0].name = lot.name;
          return snapshot;
        },
      }),
    ).rejects.toThrow(/sem confirmação/);
    expect(vault.read().outbox).toEqual([cmd]);
    await synchronize(vault, remote);
    expect(vault.read().outbox).toHaveLength(0);
    const current = vault.read().base;
    expect(current.lots[0]).toMatchObject({
      ...detail,
      id: ref,
      code: lot.code,
      active: true,
      version: "2",
    });
    expect(current.lot_events).toHaveLength(1);
    expect(current.lot_events![0]).toMatchObject({
      actor_id: owner.user,
      before: { name: lot.name },
      after: detail,
      op_id: cmd.op_id,
    });
    const change = (data: LotChange): Command => ({
      ...cmd,
      op_id: id(),
      kind: "lot_change",
      occurred_at: new Date().toISOString(),
      data: { ...data, id: ref },
    });
    const malformed = {
      ...change(close),
      data: { ...close, id: ref, base_version: "2", confirmed: false },
    };
    await expect(
      call(db, "api.push_field($1)", [JSON.stringify(malformed)]),
    ).rejects.toMatchObject({ code: "22023" });
    const closing = change({ ...close, base_version: "2" });
    expect(await remote.push(closing)).toMatchObject({ status: "applied" });
    const alternate = {
      ...created,
      op_id: id(),
      data: { id: id(), name: "IPÊ   NORTE", code: "B2" },
    } as Command;
    expect(await remote.push(alternate)).toMatchObject({ status: "applied" });
    const reopen = change({ ...close, base_version: "3", action: "reopen" });
    expect(await remote.push(reopen)).toMatchObject({ reason: "lot_name" });
    expect(await remote.reviews!(p, access.access_revision)).toMatchObject([
      { command: reopen, reason: "lot_name" },
    ]);
    const rename = change({
      ...edit,
      base_version: "3",
      detail: { ...detail, name: "Varjão" },
    });
    expect(await remote.push(rename)).toMatchObject({ status: "applied" });
    expect(
      await remote.push(
        change({ ...close, base_version: "4", action: "reopen" }),
      ),
    ).toMatchObject({ status: "applied" });
    const history = snapshotSchema.parse(
      await remote.pull(p, access.access_revision),
    );
    expect(history.lot_events?.map((e) => e.action)).toEqual([
      "edit",
      "close",
      "edit",
      "reopen",
    ]);
    expect(history.lots.find((l) => l.id === ref)).toMatchObject({
      name: "Varjão",
      code: "I1",
      active: true,
      version: "5",
    });
    expect(history.moves).toEqual([]);
    await identify(db, reader);
    const readerScope = scopeSchema.parse(
      await call(db, "api.access_scope($1)", [p]),
    );
    const restricted = snapshotSchema.parse(
      await remote.pull(p, readerScope.access_revision),
    );
    expect(restricted.lot_events?.every((e) => e.actor_id === null)).toBe(true);
    await expect(
      remote.push({
        ...closing,
        actor_id: reader.user,
        device_id: reader.device,
        access_revision: readerScope.access_revision,
      }),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.query("update core.lots set closed_at=now() where id=$1", [ref]),
    ).rejects.toMatchObject({ code: "42501" });
    await identify(db, outsider);
    await expect(remote.pull(p, access.access_revision)).rejects.toMatchObject({
      code: "42501",
    });
    expect(
      snapshotSchema.parse(await remote.pull(other, "1.1.1")),
    ).toMatchObject({ lots: [], lot_events: [] });
    expect(
      (await db.query("select id from core.lots where id=$1", [ref])).rows,
    ).toEqual([]);
    await expect(
      remote.push({
        ...closing,
        actor_id: outsider.user,
        device_id: outsider.device,
      }),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    await db.close();
  }
}, 30000);
