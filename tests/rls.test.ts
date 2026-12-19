import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { call, identify, migrate, person, provision } from "./database";
import type { PGlite } from "@electric-sql/pglite";
const id = () => crypto.randomUUID();
let db: PGlite;
const a = id(),
  b = id(),
  owner = person(),
  other = person(),
  staff = person();
const animal = id();
function cmd(kind: string, data: object, prop = a, user = owner) {
  return {
    schema_version: 1,
    op_id: id(),
    property_id: prop,
    actor_id: user.user,
    device_id: user.device,
    access_revision: "1.1.1",
    depends_on: null,
    kind,
    occurred_at: new Date().toISOString(),
    data,
  };
}
const add = (ref: string) =>
  cmd("animals", { id: ref, sex: "F", born_on: null });
const weigh = (version: string, ref = animal) =>
  cmd("weights", {
    id: id(),
    animal_id: ref,
    base_version: version,
    weight_kg: "375.250",
    method: "manual",
    source_ref: null,
  });
const push = (c: unknown) =>
  call<{ status: string; seq: string }>(db, "api.push_command($1)", [
    JSON.stringify(c),
  ]);
const change = (who: string, revision: string, permissions: string[]) =>
  call(db, "api.set_member($1,$2,$3,true,$4)", [a, who, revision, permissions]);
beforeAll(async () => {
  db = await migrate();
  await provision(db, a, owner, true);
  await provision(db, b, other, true);
  await provision(db, a, staff);
  await identify(db, owner);
  expect((await push(add(animal))).status).toBe("applied");
}, 30000);
beforeEach(async () => {
  await identify(db, owner);
});
afterAll(async () => {
  await db?.close();
});

it("força RLS, nega DML e restringe inclusive tokens sem sessão registrada", async () => {
  await db.exec("reset role");
  expect(
    await call(
      db,
      "count(*)::int from pg_class where relnamespace in ('core'::regnamespace,'private'::regnamespace) and relkind='r' and not(relrowsecurity and relforcerowsecurity)",
    ),
  ).toBe(0);
  await db.exec("set role anon");
  await expect(call(db, "api.my_properties()")).rejects.toMatchObject({
    code: "42501",
  });
  await identify(db, { ...owner, session: id() });
  expect(await call(db, "count(*)::int from core.animals")).toBe(0);
  await expect(push(add(id()))).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner);
  await expect(db.exec("delete from core.animals")).rejects.toMatchObject({
    code: "42501",
  });
  await expect(
    db.exec("select * from private.login_directory"),
  ).rejects.toMatchObject({ code: "42501" });
});
it("isola propriedades, rejeita autor falsificado e vínculo cruzado", async () => {
  await identify(db, other);
  expect(await call(db, "count(*)::int from core.animals")).toBe(0);
  await expect(push(add(id()))).rejects.toMatchObject({ code: "42501" });
  const w = {
    ...weigh("1"),
    property_id: b,
    actor_id: other.user,
    device_id: other.device,
  };
  expect((await push(w)).status).toBe("conflict");
  await expect(
    push({ ...w, actor_id: owner.user, op_id: id() }),
  ).rejects.toMatchObject({ code: "42501" });
  expect(await call(db, "count(*)::int from core.weights")).toBe(0);
  await db.exec("reset role");
  await expect(
    db.query(
      "insert into core.event_animals select $1,id,$2 from core.events limit 1",
      [b, animal],
    ),
  ).rejects.toMatchObject({ code: "23503" });
});
it("só a titular com segundo fator concede, revoga e não pode excluir seu acesso", async () => {
  await identify(db, staff);
  await expect(
    change(staff.member, "1", ["animals.read"]),
  ).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner, "aal1");
  await expect(change(staff.member, "1", [])).rejects.toMatchObject({
    code: "42501",
  });
  await identify(db, owner);
  await expect(change(owner.member, "1", [])).rejects.toThrow();
  await expect(change(staff.member, "1", ["admin.all"])).rejects.toThrow();
  expect(await change(staff.member, "1", ["animals.read"])).toBe("2");
  await identify(db, staff);
  expect(await call(db, "count(*)::int from core.animals")).toBeGreaterThan(0);
  await expect(
    push({
      ...add(id()),
      actor_id: staff.user,
      device_id: staff.device,
      access_revision: "1.2.1",
    }),
  ).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner);
  expect(await change(staff.member, "2", [])).toBe("3");
  await identify(db, staff);
  expect(await call(db, "count(*)::int from core.animals")).toBe(0);
});
it("recibo de reenvio, versão antiga, peso inválido e auditoria atômica", async () => {
  const ref = id();
  await push(add(ref));
  const w = weigh("1", ref);
  const reply = await push(w);
  expect(reply.status).toBe("applied");
  expect(await push(w)).toEqual(reply);
  expect(
    (await push({ ...w, data: { ...w.data, weight_kg: "420" } })).status,
  ).toBe("conflict");
  expect((await push(weigh("1", ref))).status).toBe("conflict");
  const invalid = weigh("2", ref);
  expect(
    (await push({ ...invalid, data: { ...invalid.data, weight_kg: "0" } }))
      .status,
  ).toBe("conflict");
  expect(
    await call(db, "count(*)::int from core.weights where animal_id=$1", [ref]),
  ).toBe(1);
  expect(
    await call(db, "version::text from core.animals where id=$1", [ref]),
  ).toBe("2");
  await db.exec("reset role");
  expect(
    await call(
      db,
      "count(*)::int from private.audit_log where operation_id=$1",
      [w.op_id],
    ),
  ).toBe(1);
  expect(
    await call(
      db,
      "count(*)::int from private.sync_conflicts where operation_id=$1",
      [invalid.op_id],
    ),
  ).toBe(1);
});
it("impede identificação vigente repetida e movimentação com origem errada", async () => {
  const one = id(),
    two = id(),
    lot = id();
  await push(add(one));
  await push(add(two));
  const tag = (ref: string) =>
    cmd("identifications", {
      id: id(),
      animal_id: ref,
      type: "ear_tag",
      value: "B01",
      base_version: "1",
    });
  expect((await push(tag(one))).status).toBe("applied");
  expect((await push(tag(two))).status).toBe("conflict");
  expect(
    (await push(cmd("lots", { id: lot, code: "L1", name: "Teste" }))).status,
  ).toBe("applied");
  const move = (v: string) =>
    cmd("movements", {
      id: id(),
      animal_id: one,
      from_lot_id: null,
      to_lot_id: lot,
      base_version: v,
      reason: "Entrada",
    });
  expect((await push(move("2"))).status).toBe("applied");
  expect((await push(move("3"))).status).toBe("conflict");
  expect(
    await call(
      db,
      "count(*)::int from core.lot_memberships where animal_id=$1",
      [one],
    ),
  ).toBe(1);
});
it("uma concessão não autoriza outro recurso e a revogação invalida a revisão anterior", async () => {
  const worker = person();
  await provision(db, a, worker);
  await identify(db, owner);
  const allowed = ["animals.read", "animals.create", "animals.offline"];
  expect(await change(worker.member, "1", allowed)).toBe("2");
  await expect(change(worker.member, "1", [])).rejects.toMatchObject({
    code: "40001",
  });
  await identify(db, worker);
  const command = {
    ...cmd("animals", { id: id(), sex: "F", born_on: null }, a, worker),
    access_revision: "1.2.1",
  };
  expect((await push(command)).status).toBe("applied");
  const copy = await call<{ weights: unknown[] }>(
    db,
    "api.field_snapshot($1,$2)",
    [a, "1.2.1"],
  );
  expect(copy?.weights).toEqual([]);
  await expect(
    push({
      ...weigh("1"),
      actor_id: worker.user,
      device_id: worker.device,
      access_revision: "1.2.1",
    }),
  ).rejects.toMatchObject({ code: "42501" });
  await identify(db, owner);
  await call(db, "api.set_member($1,$2,$3,false,$4)", [
    a,
    worker.member,
    "2",
    [],
  ]);
  await identify(db, worker);
  await expect(push(command)).rejects.toMatchObject({ code: "42501" });
  await expect(
    call(db, "api.field_snapshot($1,$2)", [a, "1.2.1"]),
  ).rejects.toMatchObject({ code: "42501" });
  expect(await call(db, "count(*)::int from core.animals")).toBe(0);
});
it("nega acesso direto com sessão ociosa ou aparelho revogado", async () => {
  const worker = person();
  await provision(db, a, worker);
  await identify(db, worker);
  expect(await call(db, "count(*)::int from api.my_properties()")).toBe(1);
  await db.exec("reset role");
  await db.query(
    "update private.app_sessions set last_seen_at=now()-interval '16 minutes' where id=$1",
    [worker.session],
  );
  await identify(db, worker);
  expect(await call(db, "count(*)::int from api.my_properties()")).toBe(0);
  await db.exec("reset role");
  await db.query(
    "update private.app_sessions set last_seen_at=now() where id=$1",
    [worker.session],
  );
  await db.query("update private.devices set revoked_at=now() where id=$1", [
    worker.device,
  ]);
  await identify(db, worker);
  expect(await call(db, "count(*)::int from api.my_properties()")).toBe(0);
});
