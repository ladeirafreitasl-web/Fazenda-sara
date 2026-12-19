import {
  canStore,
  commandSchema,
  receiptSchema,
  snapshotSchema,
  type Command,
  type Snapshot,
  type Scope,
  type RecordInput,
} from "../domain/field";
import type { Payload, Vault } from "../data/local/vault";

export interface Transport {
  push: (cmd: Command) => Promise<unknown>;
  pull: (property: string, revision: string) => Promise<unknown>;
}
export class AccessDenied extends Error {}
export class InvalidEntry extends Error {}
export function target(cmd: Command) {
  return "animal_id" in cmd.data ? cmd.data.animal_id : cmd.data.id;
}
export function canWrite(scope: Scope, kind: Command["kind"]) {
  const resource =
    kind === "weights" || kind === "movements" || kind === "lots"
      ? kind
      : "animals";
  const action = kind === "exit" || kind === "edit" ? kind : "create";
  return (
    canStore(scope, resource) &&
    scope.permissions.includes(resource + "." + action) &&
    (kind !== "movements" || canStore(scope, "lots"))
  );
}
export const canIdentify = (s: Scope) =>
  canStore(s, "identifications") &&
  s.permissions.includes("identifications.create");

export function projection({ base, outbox }: Payload) {
  const view = structuredClone(base);
  const animals = new Map(view.animals.map((a) => [a.id, a]));
  for (const op of outbox) {
    if (op.kind === "lots") {
      view.lots.push({ ...op.data, active: true });
      continue;
    }
    if (op.kind === "animals" || op.kind === "register") {
      const animal = {
        id: op.data.id,
        sex: op.data.sex,
        born_on: op.data.born_on,
        version: "1",
        status: "active" as const,
      };
      view.animals.push(animal);
      animals.set(animal.id, animal);
    } else {
      const animal = animals.get(target(op));
      if (
        !animal ||
        animal.status === "closed" ||
        animal.version !== op.data.base_version
      )
        throw new InvalidEntry("Versão do animal divergente.");
      animal.version = String(BigInt(animal.version) + 1n);
    }
    if (op.kind === "animals") continue;
    if (op.kind === "weights") {
      const { animal_id, id, weight_kg } = op.data;
      view.weights.unshift({
        animal_id,
        id,
        weight_kg,
        occurred_at: op.occurred_at,
      });
    } else if (op.kind === "movements") {
      const { id, animal_id, from_lot_id, to_lot_id, reason } = op.data;
      view.moves.push({
        id,
        animal_id,
        from_lot_id,
        to_lot_id,
        reason,
        at: op.occurred_at,
      });
    } else {
      const { id, tag, base_version, ...info } = op.data;
      const animal = animals.get(id)!;
      Object.assign(animal, {
        sex: info.sex,
        born_on: info.born_on,
        status: op.kind === "exit" ? "closed" : "active",
      });
      view.records.push({
        ...info,
        version: String(BigInt(base_version ?? 0) + 1n),
        animal_id: id,
        op_id: op.op_id,
        action: op.kind,
        at: op.occurred_at,
      });
      if (op.kind === "exit") {
        for (const t of view.tags)
          if (t.animal_id === id && !t.until) t.until = op.occurred_at;
      }
      if (tag) {
        for (const t of view.tags)
          if (t.animal_id === id && t.kind === "ear_tag" && !t.until)
            t.until = op.occurred_at;
        view.tags.push({
          animal_id: id,
          kind: "ear_tag",
          value: tag,
          since: op.occurred_at,
          until: null,
        });
      }
    }
  }
  return view;
}
export type Entry =
  | { kind: "animals"; sex: "M" | "F"; born_on: string | null }
  | { kind: "weights"; animal_id: string; weight_kg: string }
  | { kind: "lots"; code: string; name: string }
  | {
      kind: "movements";
      animal_id: string;
      to_lot_id: string | null;
      reason: string;
    }
  | { kind: "register"; detail: RecordInput }
  | { kind: "edit" | "exit"; animal_id: string; detail: RecordInput };

function buildCommand(entry: Entry, state: Payload, scope: Scope) {
  if (!canWrite(scope, entry.kind)) throw new AccessDenied();
  const view = projection(state);
  const animalId = "animal_id" in entry ? entry.animal_id : null;
  const animal = view.animals.find((a) => a.id === animalId);
  if (
    animalId &&
    (!animal ||
      animal.status === "closed" ||
      state.conflicts.some((c) => target(c.command) === animalId))
  )
    throw new InvalidEntry("Animal encerrado ou com conflito pendente.");
  const preceding = state.outbox.filter((op) => target(op) === animalId).at(-1);
  const stamp = new Date(
    Math.max(Date.now(), preceding ? Date.parse(preceding.occurred_at) + 1 : 0),
  ).toISOString();
  const today = stamp.slice(0, 10);
  const cmd = {
    schema_version: 1,
    kind: entry.kind,
    op_id: crypto.randomUUID(),
    actor_id: scope.actor_id,
    property_id: scope.property_id,
    device_id: scope.device_id,
    access_revision: scope.access_revision,
    occurred_at: stamp,
    depends_on: preceding?.op_id ?? null,
  };
  const id = crypto.randomUUID();
  const currentLot =
    view.moves.filter((m) => m.animal_id === animalId).at(-1)?.to_lot_id ??
    null;
  let data;
  switch (entry.kind) {
    case "animals":
      if (entry.born_on && entry.born_on > today)
        throw new InvalidEntry("Data futura.");
      data = { id, sex: entry.sex, born_on: entry.born_on };
      break;
    case "weights": {
      const weight = entry.weight_kg.replace(",", ".");
      if (
        view.weights.some(
          (w) =>
            w.animal_id === animalId &&
            Number(weight) === Number(w.weight_kg) &&
            Math.abs(Date.parse(w.occurred_at) - Date.parse(stamp)) < 60000,
        )
      )
        throw new InvalidEntry("Há uma pesagem igual no último minuto.");
      data = {
        id,
        animal_id: animalId,
        weight_kg: weight,
        base_version: animal?.version,
        method: "manual",
        source_ref: null,
      };
      break;
    }
    case "lots":
      if (view.lots.some((l) => l.code === entry.code))
        throw new InvalidEntry("Código de lote em uso.");
      data = { id, code: entry.code, name: entry.name };
      break;
    case "movements":
      if (
        currentLot === entry.to_lot_id ||
        (entry.to_lot_id &&
          !view.lots.some((l) => l.id === entry.to_lot_id && l.active))
      )
        throw new InvalidEntry("Escolha um lote de destino diferente.");
      data = {
        id,
        animal_id: animalId,
        base_version: animal?.version,
        from_lot_id: currentLot,
        to_lot_id: entry.to_lot_id,
        reason: entry.reason,
      };
      break;
    default: {
      const d = entry.detail;
      if (d.tag && !canIdentify(scope)) throw new AccessDenied();
      if (
        d.tag &&
        view.tags.some(
          (t) => t.kind === "ear_tag" && !t.until && t.value === d.tag,
        )
      )
        throw new InvalidEntry("O brinco " + d.tag + " já está em uso.");
      if (
        d.entered_on > today ||
        (d.born_on && d.born_on > d.entered_on) ||
        (d.exit_on && (d.exit_on < d.entered_on || d.exit_on > today))
      )
        throw new InvalidEntry(
          "Confira as datas de nascimento, entrada e saída.",
        );
      if (entry.kind === "exit" && currentLot)
        throw new InvalidEntry("Retire o animal do lote antes da baixa.");
      if (
        (entry.kind === "exit") !== !!d.exit_on ||
        (entry.kind === "exit") !== !!d.reason
      )
        throw new InvalidEntry("Informe data e motivo da saída.");
      for (const [parent, sex] of [
        [d.sire, "M"],
        [d.dam, "F"],
      ]) {
        if (
          parent &&
          !view.animals.some(
            (a) =>
              a.id === parent &&
              a.id !== animalId &&
              a.sex === sex &&
              (!d.born_on || !a.born_on || a.born_on < d.born_on),
          )
        )
          throw new InvalidEntry(
            "Confira a filiação e as datas de nascimento.",
          );
      }
      data = {
        ...d,
        id: animalId ?? id,
        base_version: animal?.version ?? null,
      };
    }
  }
  return commandSchema.parse({ ...cmd, data });
}

// Uma única transação local para o formulário coletivo. Cada animal recebe um recibo independente.
export async function enqueueMany(vault: Vault, entries: Entry[]) {
  if (!entries.length || entries.length > 100)
    throw new InvalidEntry("Informe de 1 a 100 animais por vez.");
  const state = vault.read();
  const created = entries.map((entry) => {
    const command = buildCommand(entry, state, vault.scope);
    state.outbox.push(command);
    return command;
  });
  snapshotSchema.parse(projection(state));
  await vault.commit(state);
  return created;
}
export async function enqueue(vault: Vault, entry: Entry) {
  return (await enqueueMany(vault, [entry]))[0];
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
    if (op.kind === "weights") {
      const w = weights.get(op.data.id);
      if (
        !w ||
        w.animal_id !== op.data.animal_id ||
        Number(w.weight_kg) !== Number(op.data.weight_kg)
      )
        throw Error("Pesagem sem confirmação");
    } else if (op.kind === "lots") {
      if (!snapshot.lots.some((l) => l.id === op.data.id))
        throw Error("Lote sem confirmação");
    } else if (op.kind === "movements") {
      if (!snapshot.moves.some((m) => m.id === op.data.id))
        throw Error("Movimento sem confirmação");
    } else if (
      !animals.has(op.data.id) ||
      (op.kind !== "animals" &&
        !snapshot.records.some(
          (r) => r.animal_id === op.data.id && r.op_id === op.op_id,
        ))
    ) {
      throw Error("Animal sem confirmação");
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
        !canWrite(scope, op.kind) ||
        ("tag" in op.data && op.data.tag && !canIdentify(scope))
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
    if (
      (!canStore(scope, "weights") && snapshot.weights.length) ||
      (!canStore(scope, "identifications") && snapshot.tags.length) ||
      (!canStore(scope, "lots") && snapshot.lots.length) ||
      (!canStore(scope, "movements") && snapshot.moves.length)
    )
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
