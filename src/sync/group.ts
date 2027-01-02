import type { Payload } from "../data/local/vault";
import type { Command, Snapshot } from "../domain/field";
import { groupPlan, type GroupPlan } from "../domain/group";
export type GroupCommand = Extract<Command, { kind: "group_move" }>;
export const isGroup = (op: Command): op is GroupCommand =>
  op.kind === "group_move";
export function subjects(op: Command) {
  return isGroup(op)
    ? op.data.members.map((m) => m.animal_id)
    : ["animal_id" in op.data ? op.data.animal_id : op.data.id];
}
export function touches(plan: GroupPlan, lot: string) {
  return (
    plan.to_lot_id === lot || plan.members.some((m) => m.from_lot_id === lot)
  );
}
export function waiting(data: Payload) {
  const ids = new Set(data.outbox.flatMap(subjects));
  for (const item of [...data.conflicts, ...(data.reviews ?? [])]) {
    if ("decision" in item && item.decision) continue;
    for (const id of subjects(item.command)) ids.add(id);
  }
  return ids;
}
export function destinationCreation(data: Payload, id: string | null) {
  return data.outbox.find((o) => o.kind === "lots" && o.data.id === id);
}
export function groupProblems(data: Payload, plan: GroupPlan, at: string) {
  if (!groupPlan.safeParse(plan).success)
    return ["Confira o destino, o motivo e a lista de animais sem repetição."];
  const stamp = Date.parse(at);
  if (!Number.isFinite(stamp) || stamp > Date.now())
    return ["Informe uma data efetiva válida, até o momento atual."];
  const { base } = data;
  const errors: string[] = [];
  const lots = new Map(base.lots.map((l) => [l.id, l]));
  const pending = waiting(data);
  const dest = plan.to_lot_id;
  if (dest) {
    const created = destinationCreation(data, dest);
    const lot = lots.get(dest);
    if (created) {
      if (plan.to_version !== "1" || stamp < Date.parse(created.occurred_at))
        errors.push("O destino foi criado depois da data efetiva.");
    } else if (
      !lot?.active ||
      lot.version !== plan.to_version ||
      pending.has(dest)
    )
      errors.push("Destino indisponível ou com alteração pendente.");
    else if (
      (lot.opened_at && Date.parse(lot.opened_at) > stamp) ||
      base.lot_events?.some(
        (e) =>
          e.lot_id === dest &&
          e.action === "reopen" &&
          Date.parse(e.at) > stamp,
      )
    )
      errors.push("O destino não estava aberto nessa data.");
  }
  const animals = new Map(base.animals.map((a) => [a.id, a]));
  const records = new Map(base.records.map((a) => [a.animal_id, a]));
  const moves = new Map(base.moves.map((m) => [m.animal_id, m]));
  const ids = new Set(plan.members.map((m) => m.animal_id));
  const whole = new Set(plan.whole_lots);
  if (
    [...moves.values()].some(
      (m) => m.to_lot_id && whole.has(m.to_lot_id) && !ids.has(m.animal_id),
    )
  )
    errors.push("A composição do lote inteiro mudou. Revise a seleção.");
  for (const m of plan.members) {
    const id = m.animal_id;
    const animal = animals.get(id),
      move = moves.get(id);
    const start = records.get(id)?.entered_on,
      origin = m.from_lot_id;
    const issue =
      animal?.status !== "active"
        ? "animal inativo ou indisponível"
        : pending.has(id)
          ? "há operação pendente ou conflito"
          : animal.version !== m.base_version
            ? "a ficha mudou"
            : (move?.to_lot_id ?? null) !== origin
              ? "a origem mudou"
              : origin && (!lots.get(origin)?.active || pending.has(origin))
                ? "origem indisponível ou pendente"
                : move && Date.parse(move.at) >= stamp
                  ? "data anterior ou igual à última movimentação"
                  : (start && start > at.slice(0, 10)) ||
                      (animal.born_on && animal.born_on > at.slice(0, 10))
                    ? "data anterior à entrada ou ao nascimento"
                    : null;
    if (issue) errors.push(id + " · " + issue + ".");
  }
  if (
    base.moves.length +
      plan.members.length +
      data.outbox.reduce(
        (n, o) =>
          n +
          (isGroup(o) ? o.data.members.length : Number(o.kind === "movements")),
        0,
      ) >
    10000
  )
    errors.push("O histórico excederia o limite da cópia de campo.");
  return errors;
}
export function confirmedGroup(op: GroupCommand, base: Snapshot) {
  const { data: d, op_id: id } = op;
  const headers = base.groups?.filter((g) => g.id === id);
  const header = headers?.[0];
  if (
    !header ||
    headers?.length !== 1 ||
    header.actor_id !== op.actor_id ||
    header.size !== d.members.length ||
    header.notes !== d.notes
  )
    return false;
  const moves = base.moves.filter((m) => m.id === id);
  const index = new Map(moves.map((m) => [m.animal_id, m]));
  const animals = new Map(base.animals.map((a) => [a.id, a]));
  return (
    moves.length === d.members.length &&
    d.members.every((m) => {
      const r = index.get(m.animal_id);
      return (
        r &&
        r.actor_id === op.actor_id &&
        r.from_lot_id === m.from_lot_id &&
        r.to_lot_id === d.to_lot_id &&
        r.reason === d.reason &&
        Date.parse(r.at) === Date.parse(op.occurred_at) &&
        BigInt(animals.get(m.animal_id)?.version ?? 0) > BigInt(m.base_version)
      );
    })
  );
}
