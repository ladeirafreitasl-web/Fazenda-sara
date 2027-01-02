import { it, expect } from "vitest";
import { migrate, person, identify, provision, call } from "./database";
import {
  receiptSchema,
  reviewSchema,
  scopeSchema,
  snapshotSchema,
} from "../src/domain/field";
const id = () => crypto.randomUUID();

it("grupo no banco descartável · escopo, dependência, RLS, reenvio e histórico imutável", async () => {
  const db = await migrate();
  try {
    const p = id(),
      elsewhere = id(),
      owner = person(),
      viewer = person(),
      other = person();
    await provision(db, p, owner, true);
    await provision(db, p, viewer);
    await provision(db, elsewhere, other, true);
    await identify(db, owner);
    await call(db, "api.set_member($1,$2,'1',true,$3)", [
      p,
      viewer.member,
      ["animals", "lots", "movements"].flatMap((r) => [
        r + ".read",
        r + ".offline",
      ]),
    ]);
    const access = async (property = p) =>
      scopeSchema.parse(await call(db, "api.access_scope($1)", [property]));
    const scope = await access();
    const cmd = (
      kind: string,
      data: { id: string } & Record<string, unknown>,
      depends_on: string | null = null,
    ) => ({
      kind,
      data,
      depends_on,
      op_id: kind === "group_move" ? data.id : id(),
      schema_version: 1,
      occurred_at: new Date().toISOString(),
      actor_id: owner.user,
      device_id: owner.device,
      property_id: p,
      access_revision: scope.access_revision,
    });
    const push = async (op: unknown) =>
      receiptSchema.parse(
        await call(db, "api.push_field($1)", [JSON.stringify(op)]),
      );
    const pull = async (property = p, rev = scope.access_revision) =>
      snapshotSchema.parse(
        await call(db, "api.herd_with_groups($1,$2)", [property, rev]),
      );
    const members = [id(), id()].map((animal_id) => ({
      animal_id,
      from_lot_id: null,
      base_version: "1",
    }));
    for (const { animal_id } of members)
      expect(
        (await push(cmd("animals", { id: animal_id, sex: "F", born_on: null })))
          .status,
      ).toBe("applied");
    const creation = cmd("lots", { id: id(), code: "A1", name: "Araras" });
    expect((await push(creation)).status).toBe("applied");
    const group = (lot: typeof creation) =>
      cmd(
        "group_move",
        {
          id: id(),
          members,
          whole_lots: [],
          reason: "Divisão",
          notes: "Duas fêmeas",
          to_lot_id: lot.data.id,
          to_version: "1",
        },
        lot.op_id,
      );
    const op = group(creation);
    await identify(db, viewer);
    await expect(
      push({
        ...op,
        actor_id: viewer.user,
        device_id: viewer.device,
        access_revision: (await access()).access_revision,
        depends_on: null,
      }),
    ).rejects.toThrow(/denied/);
    await identify(db, other);
    const theirs = await access(elsewhere);
    await expect(
      push({
        ...op,
        actor_id: other.user,
        device_id: other.device,
        access_revision: theirs.access_revision,
      }),
    ).rejects.toThrow(/denied/);
    await expect(pull()).rejects.toThrow();
    await identify(db, owner);
    const duplicate = cmd("lots", { id: id(), code: "A1", name: "Outro" });
    expect((await push(duplicate)).status).toBe("conflict");
    const rejected = group(duplicate);
    const refused = await push(rejected);
    expect(refused).toMatchObject({ status: "conflict", reason: "dependency" });
    expect(await push(rejected)).toEqual(refused);
    const reviews = reviewSchema
      .array()
      .parse(
        await call(db, "api.field_reviews($1,$2)", [p, scope.access_revision]),
      );
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      command: rejected,
      reason: "dependency",
      blocker: duplicate.op_id,
    });
    expect((await pull()).moves).toEqual([]);
    const receipt = await push(op);
    expect(receipt.status).toBe("applied");
    expect(await push(op)).toEqual(receipt);
    expect(
      await push({ ...op, data: { ...op.data, notes: "Outro" } }),
    ).toMatchObject({ status: "conflict", reason: "reused_id" });
    const base = await pull();
    expect(base.groups).toEqual([
      expect.objectContaining({
        id: op.op_id,
        size: 2,
        actor_id: owner.user,
        notes: "Duas fêmeas",
      }),
    ]);
    expect(base.moves).toHaveLength(2);
    expect(
      base.moves.every(
        (m) => m.id === op.op_id && m.to_lot_id === creation.data.id,
      ),
    ).toBe(true);
    expect(base.animals.map((a) => a.version)).toEqual(["2", "2"]);
    await expect(db.exec("delete from core.movements")).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      db.exec("update core.events set group_notes=null"),
    ).rejects.toThrow(/permission denied/);
    await identify(db, viewer);
    expect(
      (await pull(p, (await access()).access_revision)).groups?.[0].actor_id,
    ).toBeNull();
    await identify(db, other);
    const isolated = await pull(elsewhere, theirs.access_revision);
    expect(isolated.moves).toEqual([]);
    expect(isolated.groups).toEqual([]);
  } finally {
    await db.close();
  }
}, 30000);
