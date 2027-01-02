// Confirmações fictícias restritas ao HTML de avaliação, sem persistência.
import { lotValues, type Lot } from "@/domain/lot";
import { snapshotSchema } from "@/domain/field";
import type { Payload } from "@/data/local/vault";

const state = (l: Lot) => ({
  ...lotValues(l),
  active: l.active,
  closed_at: l.closed_at ?? null,
});
export function simulateLots(sample: Payload) {
  const next = structuredClone(sample);
  next.lastSync = Date.now();
  const { base } = next;
  for (const op of next.outbox) {
    if (op.kind === "lots") {
      base.lots.push({
        ...op.data,
        version: "1",
        created_by: op.actor_id,
        opened_at: op.occurred_at,
        active: true,
        closed_at: null,
      });
    } else if (op.kind === "group_move") {
      const d = op.data;
      (base.groups ??= []).push({
        id: op.op_id,
        actor_id: op.actor_id,
        notes: d.notes,
        size: d.members.length,
        recorded_at: new Date().toISOString(),
      });
      for (const m of d.members) {
        const a = base.animals.find((a) => a.id === m.animal_id)!;
        a.version = String(Number(a.version) + 1);
        base.moves.push({
          id: op.op_id,
          animal_id: a.id,
          from_lot_id: m.from_lot_id,
          to_lot_id: d.to_lot_id,
          reason: d.reason,
          actor_id: op.actor_id,
          at: op.occurred_at,
        });
      }
      base.moves.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    } else if (op.kind === "lot_change") {
      const d = op.data;
      const l = base.lots.find((l) => l.id === d.id)!;
      const before = state(l);
      if (d.action === "edit") Object.assign(l, d.detail);
      else {
        l.active = d.action === "reopen";
        l.closed_at = l.active ? null : op.occurred_at;
      }
      l.version = String(Number(d.base_version) + 1);
      (base.lot_events ??= []).push({
        lot_id: l.id,
        op_id: op.op_id,
        actor_id: op.actor_id,
        at: op.occurred_at,
        recorded_at: new Date().toISOString(),
        version: l.version,
        action: d.action,
        reason: d.action === "edit" ? null : d.reason,
        before,
        after: state(l),
      });
    } else continue;
    base.seq = String(Number(base.seq) + 1);
  }
  next.outbox = next.outbox.filter(
    (c) =>
      c.kind !== "lot_change" && c.kind !== "group_move" && c.kind !== "lots",
  );
  next.base = snapshotSchema.parse(base);
  return next;
}
