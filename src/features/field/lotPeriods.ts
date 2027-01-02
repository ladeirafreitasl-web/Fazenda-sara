import { canStore, type Scope, type Snapshot } from "@/domain/field";
type Weight = Snapshot["weights"][number];
type Stay = { animal: string; start: string; end?: string; readings: Weight[] };

// Cada passagem tem seu próprio conjunto de pesagens. A saída é exclusiva.
export function lotPeriods(base: Snapshot, id: string, scope: Scope) {
  if (!canStore(scope, "lots") || !canStore(scope, "movements")) return [];
  const periods: Stay[] = [];
  const current = new Map<string, Stay>();
  const byAnimal = new Map<string, Stay[]>();
  for (const m of base.moves) {
    if (m.from_lot_id === id) {
      const stay = current.get(m.animal_id);
      if (stay) stay.end = m.at;
      current.delete(m.animal_id);
    }
    if (m.to_lot_id === id) {
      const stay: Stay = { animal: m.animal_id, start: m.at, readings: [] };
      periods.push(stay);
      current.set(m.animal_id, stay);
      const rows = byAnimal.get(m.animal_id) ?? [];
      rows.push(stay);
      byAnimal.set(m.animal_id, rows);
    }
  }
  if (canStore(scope, "weights")) {
    for (const w of base.weights) {
      const at = Date.parse(w.occurred_at);
      const stays = byAnimal.get(w.animal_id);
      if (!stays) continue;
      let lo = 0,
        hi = stays.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (Date.parse(stays[mid].start) <= at) lo = mid + 1;
        else hi = mid;
      }
      const stay = stays[lo - 1];
      if (stay && (!stay.end || at < Date.parse(stay.end)))
        stay.readings.push(w);
    }
  }
  return periods.reverse();
}
