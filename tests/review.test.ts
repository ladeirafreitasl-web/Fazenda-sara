import "fake-indexeddb/auto";
import { it, expect } from "vitest";
import {
  migrate,
  provision,
  person,
  identify,
  call,
  type Person,
} from "./database";
import { Vault, vaultId } from "../src/data/local/vault";
import { scopeSchema, type Command } from "../src/domain/field";
import {
  enqueue,
  synchronize,
  keepConfirmed,
  AccessDenied,
  type Transport,
} from "../src/sync/field";
import { signPermit } from "../server/auth";
const id = () => crypto.randomUUID();
it("duas cópias cifradas, concorrência, dependências, decisão da titular e revogação", async () => {
  const db = await migrate();
  try {
    const p = id(),
      owner = person(),
      staff = person(),
      other = person(),
      elsewhere = id();
    await provision(db, p, owner, true);
    await provision(db, p, staff);
    await provision(db, elsewhere, other, true);
    const roles = [
      "animals",
      "weights",
      "lots",
      "movements",
      "identifications",
    ].flatMap((r) => ["read", "create", "offline"].map((a) => r + "." + a));
    await identify(db, owner);
    await call(db, "api.set_member($1,$2,'1',true,$3)", [
      p,
      staff.member,
      [...roles, "animals.edit"],
    ]);
    const key = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"],
    );
    const phrase = id();
    const remote: Required<Transport> = {
      push: (op) => call(db, "api.push_field($1)", [JSON.stringify(op)]),
      report: (op, b) =>
        call(db, "api.file_conflict($1,$2)", [JSON.stringify(op), b]),
      pull: (p, rev) => call(db, "api.herd_snapshot($1,$2)", [p, rev]),
      reviews: (p, rev) => call(db, "api.field_reviews($1,$2)", [p, rev]),
      keep: ({ p, revision, op, expected_seq, explanation }) =>
        call(db, "api.keep_confirmed($1,$2,$3,$4,$5)", [
          p,
          revision,
          op,
          expected_seq,
          explanation,
        ]),
    };
    async function connect(who: Person) {
      await identify(db, who);
      const scope = scopeSchema.parse(
        await call(db, "api.access_scope($1)", [p]),
      );
      const vault = await Vault.unlock(
        await vaultId(scope),
        phrase,
        key.publicKey,
        await signPermit(scope, key.privateKey),
      );
      await synchronize(vault, remote);
      return vault;
    }
    const a = await connect(owner);
    const first = await enqueue(a, {
      kind: "animals",
      sex: "F",
      born_on: null,
    });
    const animal_id = first.data.id;
    await synchronize(a, remote);
    const b = await connect(staff);
    await enqueue(a, { kind: "weights", animal_id, weight_kg: "310" });
    const w = await enqueue(b, {
      kind: "weights",
      animal_id,
      weight_kg: "320",
    });
    const l = await enqueue(b, {
      kind: "lots",
      code: "T1",
      name: "Lote offline",
    });
    const m = await enqueue(b, {
      kind: "movements",
      animal_id,
      to_lot_id: l.data.id,
      reason: "Mudar",
    });
    const y = await enqueue(b, { kind: "animals", sex: "M", born_on: null });
    const d = await enqueue(b, {
      kind: "movements",
      animal_id: y.data.id,
      to_lot_id: l.data.id,
      reason: "Entrada",
    });
    await identify(db, owner);
    await enqueue(a, { kind: "lots", code: "T1", name: "Lote já criado" });
    await synchronize(a, remote);
    await identify(db, staff);
    await synchronize(b, remote);
    const incoming = b.read().reviews!;
    expect(incoming).toHaveLength(4);
    expect(incoming.find((x) => x.command.op_id === m.op_id)?.blocker).toBe(
      w.op_id,
    );
    expect(incoming.find((x) => x.command.op_id === d.op_id)?.blocker).toBe(
      l.op_id,
    );
    expect(b.read().base.moves).toHaveLength(0);
    expect(b.read().base.weights[0].weight_kg).toBe("310.000");
    const note = "Conferido no aparelho da titular";
    const args = {
      p,
      revision: a.scope.access_revision,
      op: w.op_id,
      expected_seq: b.read().base.seq,
      explanation: note,
    };
    await expect(
      keepConfirmed(b, remote, incoming[0], note, args.expected_seq),
    ).rejects.toBeInstanceOf(AccessDenied);
    await expect(
      remote.keep({ ...args, revision: b.scope.access_revision }),
    ).rejects.toMatchObject({ code: "42501" });
    const altered = { ...w, occurred_at: new Date(0).toISOString() } as Command;
    await expect(remote.report(altered, null)).rejects.toMatchObject({
      code: "40001",
    });
    await identify(db, other);
    await expect(remote.reviews(p, args.revision)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(remote.keep(args)).rejects.toMatchObject({ code: "42501" });
    await identify(db, owner);
    await synchronize(a, remote);
    const item = a.read().reviews!.find((r) => r.command.op_id === w.op_id)!;
    expect(item.command).toEqual(w);
    await expect(
      remote.keep({ ...args, expected_seq: "0" }),
    ).rejects.toMatchObject({ code: "40001" });
    await expect(
      keepConfirmed(
        a,
        {
          ...remote,
          keep: async (input) => {
            await remote.keep(input);
            throw Error("resposta perdida");
          },
        },
        item,
        note,
        args.expected_seq,
      ),
    ).rejects.toThrow("resposta perdida");
    await keepConfirmed(a, remote, item, note, args.expected_seq);
    expect(
      a.read().reviews!.find((r) => r.command.op_id === w.op_id)?.decision?.by,
    ).toBe(owner.user);
    await expect(
      remote.keep({ ...args, explanation: "Outra decisão" }),
    ).rejects.toMatchObject({ code: "40001" });
    await identify(db, staff);
    await synchronize(b, remote);
    expect(b.read().conflicts).toHaveLength(3);
    expect(
      b.read().reviews!.find((r) => r.command.op_id === w.op_id)?.command,
    ).toEqual(w);
    expect(await remote.push(d)).toMatchObject({ status: "conflict" });
    // Ordem inversa: a equipe envia primeiro edição e transferência.
    await identify(db, owner);
    const today = new Date().toISOString().slice(0, 10);
    const detail = {
      sex: "F" as const,
      born_on: null,
      entered_on: today,
      exit_on: null,
      reason: null,
      breed: null,
      category: null,
      phase: "Cria" as const,
      origin: null,
      sire: null,
      dam: null,
      tag: null,
    };
    const editable = await enqueue(a, { kind: "register", detail });
    const removed = await enqueue(a, { kind: "register", detail });
    const moving = await enqueue(a, { kind: "register", detail });
    const pasture = await enqueue(a, {
      kind: "lots",
      code: "T2",
      name: "Destino",
    });
    await synchronize(a, remote);
    await identify(db, staff);
    await synchronize(b, remote);
    const edit = await enqueue(a, {
      kind: "edit",
      animal_id: editable.data.id,
      detail: { ...detail, breed: "Proposta" },
    });
    const transfer = await enqueue(a, {
      kind: "movements",
      animal_id: moving.data.id,
      to_lot_id: pasture.data.id,
      reason: "Proposta",
    });
    const duplicate = await enqueue(a, {
      kind: "register",
      detail: { ...detail, tag: "CAMPO-1" },
    });
    await enqueue(b, {
      kind: "edit",
      animal_id: editable.data.id,
      detail: { ...detail, breed: "Confirmada" },
    });
    await enqueue(b, {
      kind: "movements",
      animal_id: moving.data.id,
      to_lot_id: b.read().base.lots.find((l) => l.code === "T1")!.id,
      reason: "Confirmada",
    });
    await enqueue(b, {
      kind: "register",
      detail: { ...detail, tag: "CAMPO-1" },
    });
    await synchronize(b, remote);
    await identify(db, owner);
    await enqueue(a, {
      kind: "exit",
      animal_id: removed.data.id,
      detail: { ...detail, exit_on: today, reason: "Saída de teste" },
    });
    await synchronize(a, remote);
    const checked = a.read();
    for (const op of [edit, transfer, duplicate]) {
      expect(
        checked.reviews!.some(
          (r) => r.command.op_id === op.op_id && !r.decision,
        ),
      ).toBe(true);
    }
    expect(
      checked.base.records
        .filter((r) => r.animal_id === editable.data.id)
        .at(-1)?.breed,
    ).toBe("Confirmada");
    expect(checked.base.tags.filter((t) => t.value === "CAMPO-1")).toHaveLength(
      1,
    );
    expect(checked.base.moves.map((m) => m.reason)).toEqual(["Confirmada"]);
    await identify(db, staff);
    const afterExit = await enqueue(b, {
      kind: "weights",
      animal_id: removed.data.id,
      weight_kg: "200",
    });
    await synchronize(b, remote);
    expect(
      b.read().reviews!.find((r) => r.command.op_id === afterExit.op_id)
        ?.reason,
    ).toBe("version");
    expect(
      b.read().base.animals.find((animal) => animal.id === removed.data.id)
        ?.status,
    ).toBe("closed");

    const pending = await enqueue(b, {
      kind: "animals",
      sex: "F",
      born_on: null,
    });
    await identify(db, owner);
    await call(db, "api.set_member($1,$2,'2',false,'{}')", [p, staff.member]);
    await identify(db, staff);
    await expect(remote.push(pending)).rejects.toMatchObject({ code: "42501" });
    await expect(
      remote.reviews(p, b.scope.access_revision),
    ).rejects.toMatchObject({ code: "42501" });
    await db.exec("reset role");
    expect(
      await call(
        db,
        "count(*)::int from private.audit_log where action='keep_confirmed'",
      ),
    ).toBe(1);
    expect(await call(db, "count(*)::int from private.review_decisions")).toBe(
      1,
    );
    expect(await call(db, "count(*)::int from core.weights")).toBe(1);
  } finally {
    await db.close();
  }
}, 45000);
