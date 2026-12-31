import type { Payload } from "@/data/local/vault";
import type { Command, Scope } from "@/domain/field";
import { canStore } from "@/domain/field";
import {
  lotChange,
  lotIssue,
  sameDetail,
  type Lot,
  type LotEvent,
  type LotChange,
} from "@/domain/lot";

export type LotCommand = Extract<Command, { kind: "lot_change" }>;
export function canChange(scope: Scope, action: LotChange["action"]) {
  return (
    canStore(scope, "lots") &&
    scope.permissions.includes("lots." + action) &&
    (action !== "close" || canStore(scope, "movements"))
  );
}
export function pendingLot(data: Payload, id: string) {
  return data.outbox.find(
    (c): c is LotCommand => c.kind === "lot_change" && c.data.id === id,
  );
}
export function blockedLot(data: Payload, lot: Lot) {
  if (!lot.version)
    return "Sincronize para obter a versão confirmada deste lote.";
  if (pendingLot(data, lot.id))
    return "Aguarde a sincronização da alteração pendente.";
  const conflict = (c: Command) =>
    c.kind === "lot_change" && c.data.id === lot.id;
  if (
    data.conflicts.some((c) => conflict(c.command)) ||
    data.reviews?.some((r) => !r.decision && conflict(r.command))
  )
    return "Conflito em análise. Consulte a central de sincronização.";
}
export function closeIssue(data: Payload, id: string) {
  const members = new Set<string>();
  for (const m of data.base.moves) {
    if (m.from_lot_id === id) members.delete(m.animal_id);
    if (m.to_lot_id === id) members.add(m.animal_id);
  }
  if (members.size)
    return members.size === 1
      ? "Há 1 animal vinculado. O lote precisa estar vazio para encerrar."
      : "Há " +
          members.size +
          " animais vinculados. O lote precisa estar vazio para encerrar.";
  if (
    data.outbox.some(
      (c) =>
        c.kind === "movements" &&
        (c.data.to_lot_id === id || c.data.from_lot_id === id),
    )
  )
    return "Há movimentações pendentes. Sincronize e confira a composição.";
}
export function checkChange(data: Payload, d: LotChange, lots: Lot[]) {
  if (!lotChange.safeParse(d).success)
    return "Confira os campos e a confirmação da operação.";
  const lot = data.base.lots.find((l) => l.id === d.id);
  if (!lot) return "Sincronize o cadastro do lote primeiro.";
  return (
    blockedLot(data, lot) ??
    lotIssue(lot, d, lots) ??
    (d.action === "close" ? closeIssue(data, d.id) : undefined)
  );
}
export function confirmedChange(c: LotCommand, e: LotEvent | undefined) {
  const d = c.data;
  return (
    !!e &&
    e.op_id === c.op_id &&
    e.lot_id === d.id &&
    e.action === d.action &&
    e.actor_id === c.actor_id &&
    Date.parse(e.at) === Date.parse(c.occurred_at) &&
    BigInt(e.version) === BigInt(d.base_version) + 1n &&
    (d.action === "edit"
      ? sameDetail(d.detail, e.after) && e.before.active === e.after.active
      : e.reason === d.reason &&
        e.before.active !== e.after.active &&
        e.after.active === (d.action === "reopen"))
  );
}
