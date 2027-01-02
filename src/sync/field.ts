import {
  confirmedGroup,
  destinationCreation,
  groupProblems,
  isGroup,
  subjects,
} from "./group";
import type { GroupPlan } from "../domain/group";
import {
  canChange,
  checkChange,
  confirmedChange,
  pendingLot,
  reservedName,
} from "./lot";
import { nameKey, type LotChange } from "../domain/lot";
import { birthFields, sameBirth } from "../domain/birth";
import {
  canStore,
  commandSchema,
  receiptSchema,
  reviewSchema,
  keepSchema,
  type KeepRequest,
  type Review,
  snapshotSchema,
  type Command,
  type IdentityChange,
  type Snapshot,
  type Scope,
  type RecordInput,
} from "../domain/field";
import type { Payload, Vault } from "../data/local/vault";

export interface Transport {
  report?: (cmd: Command, blocker: string | null) => Promise<unknown>;
  reviews?: (p: string, revision: string) => Promise<unknown>;
  keep?: (args: KeepRequest) => Promise<unknown>;
  push: (cmd: Command) => Promise<unknown>;
  pull: (property: string, revision: string) => Promise<unknown>;
}
export class ConnectionFailure extends Error {}
export class StaleReview extends Error {}
export class AccessDenied extends Error {}
export class InvalidEntry extends Error {}
export function target(cmd: Command) {
  return "animal_id" in cmd.data ? cmd.data.animal_id : cmd.data.id;
}
export function canWrite(scope: Scope, kind: Command["kind"]) {
  if (kind === "group_move") return canWrite(scope, "movements");
  if (kind === "lot_change") return false; // A ação específica é obrigatória.
  const resource =
    kind === "identifications" ||
    kind === "weights" ||
    kind === "movements" ||
    kind === "lots"
      ? kind
      : "animals";
  const action = kind === "exit" || kind === "edit" ? kind : "create";
  return (
    canStore(scope, resource) &&
    scope.permissions.includes(resource + "." + action) &&
    (kind !== "movements" || canStore(scope, "lots"))
  );
}
function permitted(scope: Scope, op: Command | Entry) {
  return op.kind === "lot_change"
    ? canChange(scope, op.data.action)
    : canWrite(scope, op.kind);
}
export const canIdentify = (s: Scope) =>
  canStore(s, "identifications") &&
  s.permissions.includes("identifications.create");

export function projection({ base, outbox }: Payload) {
  const view = structuredClone(base);
  const animals = new Map(view.animals.map((a) => [a.id, a]));
  for (const op of outbox) {
    // Até a confirmação, preservar a situação, o nome e os indicadores oficiais.
    if (op.kind === "lot_change" || isGroup(op)) continue;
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
    if (op.kind === "identifications") {
      const { animal_id, type, previous, value, action } = op.data;
      const current = view.tags.find(
        (t) => t.animal_id === animal_id && t.kind === type && !t.until,
      );
      if ((current?.value ?? null) !== previous)
        throw new InvalidEntry("Identificação anterior divergente.");
      if (current && action !== "primary") current.until = op.occurred_at;
      if (value)
        view.tags.push({
          animal_id,
          kind: type,
          value,
          since: op.occurred_at,
          until: null,
          op_id: op.op_id,
        });
      (view.identity_events ??= []).push({
        animal_id,
        type,
        previous,
        value,
        action,
        version: animals.get(animal_id)!.version,
        op_id: op.op_id,
        at: op.occurred_at,
      });
    } else if (op.kind === "weights") {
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
      // Uma edição legada sem mudança de data não apaga a precisão conhecida.
      const metadata =
        !info.date_precision && animal.born_on === info.born_on
          ? birthFields(animal)
          : birthFields(info);
      Object.assign(animal, {
        date_precision: null,
        approx_age_months: null,
        age_reference_on: null,
        ...metadata,
        sex: info.sex,
        born_on: info.born_on,
        status: op.kind === "exit" ? "closed" : "active",
      });
      view.records.push({
        ...info,
        ...metadata,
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
          op_id: op.op_id,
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
  | { kind: "group_move"; plan: GroupPlan; at: string }
  | { kind: "lot_change"; data: LotChange }
  | ({ kind: "identifications"; animal_id: string } & IdentityChange)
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

function buildCommand(
  entry: Entry,
  state: Payload,
  scope: Scope,
  nextId: () => string,
) {
  if (!permitted(scope, entry)) throw new AccessDenied();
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
  if (
    animalId &&
    [
      ...state.outbox,
      ...state.conflicts.map((c) => c.command),
      ...(state.reviews ?? []).filter((r) => !r.decision).map((r) => r.command),
    ].some((o) => isGroup(o) && subjects(o).includes(animalId))
  )
    throw new InvalidEntry(
      "Movimentação coletiva em análise. Sincronize e confira a ficha.",
    );
  const preceding = state.outbox.filter((op) => target(op) === animalId).at(-1);
  const stamp = new Date(
    Math.max(Date.now(), preceding ? Date.parse(preceding.occurred_at) + 1 : 0),
  ).toISOString();
  const today = stamp.slice(0, 10);
  const cmd = {
    schema_version: 1,
    kind: entry.kind,
    op_id: nextId(),
    actor_id: scope.actor_id,
    property_id: scope.property_id,
    device_id: scope.device_id,
    access_revision: scope.access_revision,
    occurred_at: stamp,
    depends_on: preceding?.op_id ?? null,
  };
  const id = nextId();
  const currentLot =
    view.moves.filter((m) => m.animal_id === animalId).at(-1)?.to_lot_id ??
    null;
  let data;
  switch (entry.kind) {
    case "group_move": {
      const errors = groupProblems(state, entry.plan, entry.at);
      if (errors.length) throw new InvalidEntry(errors[0]);
      return commandSchema.parse({
        ...cmd,
        occurred_at: entry.at,
        depends_on:
          destinationCreation(state, entry.plan.to_lot_id)?.op_id ?? null,
        data: { ...entry.plan, id: cmd.op_id },
      });
    }
    case "animals":
      if (entry.born_on && entry.born_on > today)
        throw new InvalidEntry("Data futura.");
      data = { id, sex: entry.sex, born_on: entry.born_on };
      break;
    case "identifications": {
      const { type, previous, action, value } = entry;
      const current = view.tags.find(
        (t) => t.animal_id === animalId && t.kind === type && !t.until,
      );
      if (
        (current?.value ?? null) !== previous ||
        (action === "assign") !== !current
      )
        throw new InvalidEntry(
          "Confira a identificação vigente antes de continuar.",
        );
      if (current && Date.parse(stamp) <= Date.parse(current.since))
        throw new InvalidEntry(
          "Confira o relógio do aparelho e o início da identificação.",
        );
      if (value && view.tags.some((t) => t.value === value))
        throw new InvalidEntry(
          "Identificação já registrada, inclusive no histórico.",
        );
      data = {
        id,
        animal_id: animalId,
        base_version: animal?.version,
        type,
        previous,
        action,
        value,
      };
      break;
    }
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
    case "lot_change": {
      const issue = checkChange(state, entry.data, view.lots);
      if (issue) throw new InvalidEntry(issue);
      data = entry.data;
      break;
    }
    case "lots":
      if (
        reservedName(state, entry.name) ||
        view.lots.some(
          (l) => l.active && nameKey(l.name) === nameKey(entry.name),
        )
      )
        throw new InvalidEntry("Nome de lote ativo em uso.");
      if (view.lots.some((l) => l.code === entry.code))
        throw new InvalidEntry("Código de lote em uso.");
      data = { id, code: entry.code, name: entry.name };
      break;
    case "movements":
      if (
        currentLot === entry.to_lot_id ||
        (entry.to_lot_id &&
          (!view.lots.some((l) => l.id === entry.to_lot_id && l.active) ||
            pendingLot(state, entry.to_lot_id)?.data.action === "close"))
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
      if (d.tag && view.tags.some((t) => t.value === d.tag))
        throw new InvalidEntry(
          "O brinco " + d.tag + " já está em uso ou consta no histórico.",
        );
      if (
        d.entered_on > today ||
        (d.age_reference_on && d.age_reference_on > today) ||
        (d.born_on && d.born_on > d.entered_on) ||
        (d.exit_on && (d.exit_on < d.entered_on || d.exit_on > today))
      )
        throw new InvalidEntry(
          "Confira as datas de nascimento, entrada e saída.",
        );
      if (
        entry.kind === "exit" &&
        animal &&
        d.date_precision &&
        !sameBirth(d, animal)
      )
        throw new InvalidEntry(
          "A saída não pode alterar a idade ou o nascimento.",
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

// Recebe uma cópia isolada do cofre ou os dados sintéticos da prévia.
export function prepareBatch(
  state: Payload,
  scope: Scope,
  entries: Entry[],
  nextId: () => string = () => crypto.randomUUID(),
) {
  if (!entries.length || entries.length > 100)
    throw new InvalidEntry("Informe de 1 a 100 animais por vez.");
  const created = entries.map((entry) => {
    const command = buildCommand(entry, state, scope, nextId);
    state.outbox.push(command);
    return command;
  });
  snapshotSchema.parse(projection(state));
  return created;
}
// Uma transação local para o grupo. Cada animal recebe um recibo independente.
export async function enqueueMany(vault: Vault, entries: Entry[]) {
  const state = vault.read();
  const created = prepareBatch(state, vault.scope, entries);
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
    if (op.kind === "identifications") {
      const change = snapshot.identity_events?.find(
        (c) => c.op_id === op.op_id,
      );
      const d = op.data;
      if (
        !change ||
        change.animal_id !== d.animal_id ||
        change.type !== d.type ||
        change.action !== d.action ||
        change.previous !== d.previous ||
        change.value !== d.value ||
        change.version !== String(BigInt(d.base_version) + 1n) ||
        (d.value &&
          !snapshot.tags.some(
            (t) =>
              t.animal_id === d.animal_id &&
              t.kind === d.type &&
              t.value === d.value &&
              t.op_id === op.op_id,
          ))
      )
        throw Error("Identificação sem confirmação.");
    } else if (op.kind === "weights") {
      const w = weights.get(op.data.id);
      if (
        !w ||
        w.animal_id !== op.data.animal_id ||
        Number(w.weight_kg) !== Number(op.data.weight_kg)
      )
        throw Error("Pesagem sem confirmação");
    } else if (isGroup(op)) {
      if (!confirmedGroup(op, snapshot))
        throw Error("Movimentação coletiva sem confirmação integral.");
    } else if (op.kind === "lot_change") {
      const event = snapshot.lot_events?.find((e) => e.op_id === op.op_id);
      const current = snapshot.lots.find((l) => l.id === op.data.id);
      if (!confirmedChange(op, event, current))
        throw Error("Alteração do lote sem confirmação.");
    } else if (op.kind === "lots") {
      if (
        !snapshot.lots.some(
          (l) =>
            l.id === op.data.id &&
            l.code === op.data.code &&
            (l.name === op.data.name ||
              snapshot.lot_events?.some(
                (e) =>
                  e.lot_id === l.id &&
                  e.version === "2" &&
                  e.before.name === op.data.name,
              )),
        )
      )
        throw Error("Lote sem confirmação");
    } else if (op.kind === "movements") {
      if (
        !snapshot.moves.some(
          (m) =>
            m.id === op.data.id &&
            m.animal_id === op.data.animal_id &&
            m.from_lot_id === op.data.from_lot_id &&
            m.to_lot_id === op.data.to_lot_id &&
            m.reason === op.data.reason,
        )
      )
        throw Error("Movimento sem confirmação");
    } else if (
      !animals.has(op.data.id) ||
      (op.kind !== "animals" &&
        !snapshot.records.some(
          (r) =>
            r.animal_id === op.data.id &&
            r.op_id === op.op_id &&
            (!op.data.date_precision || sameBirth(r, op.data)),
        ))
    ) {
      throw Error("Animal sem confirmação");
    }
  }
}

// O lote local só sai da fila após receber todos os recibos e conferir a cópia confirmada.
// Se a conexão cair, repetir o mesmo op_id é seguro mesmo depois do commit remoto.
export async function synchronize(
  vault: Vault,
  transport: Transport,
  progress?: (done: number, total: number) => void,
) {
  const state = vault.read();
  const { scope, revision } = vault;
  const applied: Command[] = [];
  const blocked = new Set(state.conflicts.map((c) => c.command.op_id));
  const failedCreations = new Map<string, string>();
  const receipts: NonNullable<Payload["recent"]> = [];
  let minimum = BigInt(state.base.seq);
  let done = 0;
  try {
    for (const op of state.outbox) {
      progress?.(done++, state.outbox.length);
      if (
        op.actor_id !== scope.actor_id ||
        op.property_id !== scope.property_id ||
        op.device_id !== scope.device_id ||
        op.access_revision !== scope.access_revision ||
        !permitted(scope, op) ||
        ("tag" in op.data && op.data.tag && !canIdentify(scope))
      )
        throw new AccessDenied();
      // A criação do lote ou dos pais também pode bloquear um comando da ficha.
      const refs =
        op.kind === "movements"
          ? [op.data.to_lot_id]
          : "sire" in op.data
            ? [op.data.sire, op.data.dam]
            : [];
      const blocker =
        op.depends_on && blocked.has(op.depends_on)
          ? op.depends_on
          : refs.map((ref) => ref && failedCreations.get(ref)).find(Boolean);
      // O servidor verifica a criação do destino e preserva o grupo recusado inteiro.
      if (blocker && !isGroup(op)) {
        state.conflicts.push({ command: op, reason: "dependency", blocker });
        blocked.add(op.op_id);
        if (op.kind === "register") failedCreations.set(op.data.id, op.op_id);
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
        if (
          op.kind === "lots" ||
          op.kind === "register" ||
          op.kind === "animals"
        )
          failedCreations.set(op.data.id, op.op_id);
      } else {
        applied.push(op);
        receipts.push({
          op: op.op_id,
          kind: op.kind,
          seq: receipt.seq,
          at: op.occurred_at,
        });
        if (BigInt(receipt.seq) > minimum) minimum = BigInt(receipt.seq);
      }
    }
    progress?.(done, state.outbox.length);
    if (transport.report && transport.reviews)
      await updateReviews(state, scope, transport.report, transport.reviews);
    const snapshot = snapshotSchema.parse(
      await transport.pull(scope.property_id, scope.access_revision),
    );
    validatePull(snapshot, applied, minimum);
    if (
      (!canStore(scope, "weights") && snapshot.weights.length) ||
      (!canStore(scope, "identifications") &&
        (snapshot.tags.length || snapshot.identity_events?.length)) ||
      (!canStore(scope, "lots") &&
        (snapshot.lots.length || snapshot.lot_events?.length)) ||
      (!canStore(scope, "movements") &&
        (snapshot.moves.length || snapshot.groups?.length))
    )
      throw new AccessDenied();
    await vault.commit(
      {
        ...state,
        base: snapshot,
        outbox: [],
        lastSync: Date.now(),
        receiptRevision: scope.access_revision,
        confirmed: (state.confirmed ?? 0) + applied.length,
        recent: [...receipts.reverse(), ...(state.recent ?? [])].slice(0, 50),
      },
      false,
      revision,
    );
  } catch (error) {
    if (error instanceof AccessDenied) await vault.quarantine();
    throw error;
  }
}

async function updateReviews(
  state: Payload,
  scope: Scope,
  report: NonNullable<Transport["report"]>,
  reviews: NonNullable<Transport["reviews"]>,
) {
  const filed = new Set(state.reviews?.map((item) => item.command.op_id));
  const unsafe = new Set<string>();
  for (const { command, reason, blocker } of state.conflicts) {
    // A recusa coletiva e a proposta são gravadas na mesma transação.
    if (filed.has(command.op_id) || isGroup(command)) continue;
    const dependency =
      blocker ?? (reason === "dependency" ? command.depends_on : null);
    if (reason === "reused_id" || (dependency && unsafe.has(dependency))) {
      unsafe.add(command.op_id);
      continue;
    }
    if ((await report(command, dependency)) !== command.op_id)
      throw new Error("Proposta sem recibo");
  }
  const feed = reviewSchema
    .array()
    .parse(await reviews(scope.property_id, scope.access_revision));
  const reviewed = new Set<string>();
  for (const { command: c, decision } of feed) {
    if (
      c.property_id !== scope.property_id ||
      (!scope.owner &&
        (c.actor_id !== scope.actor_id ||
          c.device_id !== scope.device_id ||
          c.access_revision !== scope.access_revision ||
          !permitted(scope, c)))
    )
      throw new AccessDenied();
    if (decision) reviewed.add(c.op_id);
  }
  for (const { command, reason } of state.conflicts) {
    if (
      isGroup(command) &&
      reason !== "reused_id" &&
      !feed.some(
        (r) =>
          r.command.op_id === command.op_id &&
          JSON.stringify(r.command) === JSON.stringify(command),
      )
    )
      throw Error("Proposta coletiva sem confirmação.");
  }
  state.reviews = feed;
  state.conflicts = state.conflicts.filter(
    (c) => c.reason === "reused_id" || !reviewed.has(c.command.op_id),
  );
}

// O banco compara a revisão exibida sob o mesmo bloqueio das gravações.
export async function keepConfirmed(
  vault: Vault,
  channel: Transport,
  item: Review,
  note: string,
  reviewedSeq: string,
) {
  const state = vault.read();
  const { scope } = vault;
  if (
    !scope.owner ||
    !channel.keep ||
    !channel.reviews ||
    !channel.report ||
    item.command.property_id !== scope.property_id
  )
    throw new AccessDenied();
  const op = item.command.op_id;
  if (
    reviewedSeq !== state.base.seq ||
    state.outbox.length ||
    !state.reviews?.some((r) => r.command.op_id === op && !r.decision)
  )
    throw new StaleReview();
  const args = keepSchema.parse({
    p: scope.property_id,
    revision: scope.access_revision,
    op,
    expected_seq: reviewedSeq,
    explanation: note,
  });
  try {
    if ((await channel.keep(args)) !== op) throw new StaleReview();
  } catch (error) {
    if (error instanceof AccessDenied) await vault.quarantine();
    throw error;
  }
  await synchronize(vault, channel);
  if (!vault.read().reviews?.some((r) => r.command.op_id === op && r.decision))
    throw new StaleReview();
}
