import {
  canStore,
  commandSchema,
  receiptSchema,
  snapshotSchema,
  type Command,
  type Snapshot,
} from "../domain/field";
import type { Payload, Vault } from "../data/local/vault";

export interface Transport {
  push: (cmd: Command) => Promise<unknown>;
  pull: (property: string, revision: string) => Promise<unknown>;
}
export class AccessDenied extends Error {}

function target(cmd: Command) {
  return cmd.kind === "animals" ? cmd.data.id : cmd.data.animal_id;
}
export function projection({ base, outbox }: Payload) {
  const view = structuredClone(base);
  const animals = new Map(view.animals.map((a) => [a.id, a]));
  for (const op of outbox) {
    if (op.kind === "animals") {
      const animal = { ...op.data, version: "1" };
      view.animals.push(animal);
      animals.set(animal.id, animal);
    } else {
      const animal = animals.get(op.data.animal_id);
      if (!animal || animal.version !== op.data.base_version)
        throw Error("Versão inválida");
      animal.version = String(BigInt(animal.version) + 1n);
      const { animal_id, id, weight_kg } = op.data;
      view.weights.unshift({
        animal_id,
        id,
        weight_kg,
        occurred_at: op.occurred_at,
      });
    }
  }
  return view;
}
type Entry =
  | { kind: "animals"; sex: "M" | "F"; born_on: string | null }
  | { kind: "weights"; animal_id: string; weight_kg: string };
export async function enqueue(vault: Vault, entry: Entry) {
  const state = vault.read();
  const scope = vault.scope;
  if (
    !canStore(scope, entry.kind) ||
    !scope.permissions.includes(entry.kind + ".create")
  )
    throw new AccessDenied();
  const view = projection(state);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const cmd = {
    schema_version: 1,
    kind: entry.kind,
    op_id: crypto.randomUUID(),
    actor_id: scope.actor_id,
    property_id: scope.property_id,
    device_id: scope.device_id,
    access_revision: scope.access_revision,
    occurred_at: now,
  };
  let operation: Command;
  if (entry.kind === "animals") {
    if (entry.born_on && entry.born_on > now.slice(0, 10))
      throw Error("Data futura");
    operation = commandSchema.parse({
      ...cmd,
      depends_on: null,
      data: { id, sex: entry.sex, born_on: entry.born_on },
    });
  } else {
    const animal = view.animals.find((a) => a.id === entry.animal_id);
    if (!animal || state.conflicts.some((c) => target(c.command) === animal.id))
      throw Error("Conferir animal");
    const parent = [...state.outbox]
      .reverse()
      .find((c) => target(c) === animal.id);
    const weight = entry.weight_kg.replace(",", ".");
    if (
      view.weights.some(
        (w) =>
          w.animal_id === animal.id &&
          Number(weight) === Number(w.weight_kg) &&
          Math.abs(Date.parse(w.occurred_at) - Date.parse(now)) < 60000,
      )
    )
      throw Error("Confira a última pesagem");
    operation = commandSchema.parse({
      ...cmd,
      depends_on: parent?.op_id ?? null,
      data: {
        id,
        animal_id: animal.id,
        weight_kg: weight,
        base_version: animal.version,
        method: "manual",
        source_ref: null,
      },
    });
  }
  state.outbox.push(operation);
  snapshotSchema.parse(projection(state));
  await vault.commit(state);
  return operation;
}

function validatePull(snapshot: Snapshot, applied: Command[], minimum: bigint) {
  const animals = new Set(snapshot.animals.map((a) => a.id));
  const weights = new Map(snapshot.weights.map((w) => [w.id, w]));
  if (
    BigInt(snapshot.seq) < minimum ||
    animals.size !== snapshot.animals.length ||
    weights.size !== snapshot.weights.length
  )
    throw Error("Cópia inconsistente");
  for (const op of applied) {
    if (op.kind === "animals") {
      if (!animals.has(op.data.id)) throw Error("Animal sem confirmação");
    } else {
      const w = weights.get(op.data.id);
      if (
        !w ||
        w.animal_id !== op.data.animal_id ||
        Number(w.weight_kg) !== Number(op.data.weight_kg)
      )
        throw Error("Pesagem sem confirmação");
    }
  }
}

// O lote local só sai da fila após receber todos os recibos e conferir a cópia confirmada.
// Se a conexão cair, repetir o mesmo op_id é seguro mesmo depois do commit remoto.
export async function synchronize(vault: Vault, transport: Transport) {
  const state = vault.read();
  const { scope, revision } = vault;
  const applied: Command[] = [];
  const blocked = new Set(state.conflicts.map((c) => c.command.op_id));
  let minimum = BigInt(state.base.seq);
  try {
    for (const op of state.outbox) {
      if (
        op.actor_id !== scope.actor_id ||
        op.property_id !== scope.property_id ||
        op.device_id !== scope.device_id ||
        op.access_revision !== scope.access_revision ||
        !canStore(scope, op.kind) ||
        !scope.permissions.includes(op.kind + ".create")
      )
        throw new AccessDenied();
      if (op.depends_on && blocked.has(op.depends_on)) {
        state.conflicts.push({ command: op, reason: "dependency" });
        blocked.add(op.op_id);
        continue;
      }
      const receipt = receiptSchema.parse(await transport.push(op));
      if (
        receipt.op_id !== op.op_id ||
        (receipt.id && receipt.id !== op.data.id)
      )
        throw Error("Recibo divergente");
      if (receipt.status === "conflict") {
        state.conflicts.push({
          command: op,
          reason: receipt.reason ?? "conflict",
        });
        blocked.add(op.op_id);
      } else {
        applied.push(op);
        if (BigInt(receipt.seq) > minimum) minimum = BigInt(receipt.seq);
      }
    }
    const snapshot = snapshotSchema.parse(
      await transport.pull(scope.property_id, scope.access_revision),
    );
    validatePull(snapshot, applied, minimum);
    if (!canStore(scope, "weights") && snapshot.weights.length)
      throw new AccessDenied();
    await vault.commit(
      { ...state, base: snapshot, outbox: [] },
      false,
      revision,
    );
  } catch (error) {
    if (error instanceof AccessDenied) await vault.quarantine();
    throw error;
  }
}
