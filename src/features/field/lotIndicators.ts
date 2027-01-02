import {
  canStore,
  phases,
  type Scope,
  type Snapshot,
} from "../../domain/field";
import { counts, herd, type Animal } from "./herd";

export type Lot = Snapshot["lots"][number];
const DAY = 86_400_000;
type Weight = Snapshot["weights"][number];
type Reading = { at: number; grams: number | null };

// O contrato do caderno usa UTC. Não aplicar janela de validade nem depender
// do fuso do aparelho. Empate contraditório no último instante invalida o dia.
export function weightIndex(weights: Weight[], now = Date.now()) {
  const index = new Map<string, Map<number, Reading>>();
  for (const w of weights) {
    const at = Date.parse(w.occurred_at);
    const grams = Math.round(Number(w.weight_kg) * 1000);
    if (
      !Number.isFinite(at) ||
      at > now ||
      !Number.isSafeInteger(grams) ||
      grams <= 0
    )
      continue;
    const day = Math.floor(at / DAY);
    const days = index.get(w.animal_id) ?? new Map<number, Reading>();
    const current = days.get(day);
    if (!current || at > current.at) days.set(day, { at, grams });
    else if (current.at === at && current.grams !== grams) current.grams = null;
    index.set(w.animal_id, days);
  }
  return index;
}

export function validReadings(days?: Map<number, Reading>) {
  return days
    ? [...days]
        .filter(([, value]) => value.grams !== null)
        .sort(([a], [b]) => b - a)
    : [];
}

export function weightSummary(
  members: Animal[],
  index: ReturnType<typeof weightIndex>,
) {
  let weighed = 0,
    pairs = 0,
    sum = 0,
    gain = 0;
  let first = Infinity,
    last = -Infinity;
  for (const a of members) {
    const [latest, previous] = validReadings(index.get(a.id));
    if (!latest) continue;
    const [day, value] = latest;
    weighed++;
    sum += value.grams!;
    first = Math.min(first, day);
    last = Math.max(last, day);
    if (previous) {
      pairs++;
      gain += (value.grams! - previous[1].grams!) / (day - previous[0]);
    }
  }
  return {
    weighed,
    pairs,
    missing: members.length - weighed,
    averageKg: weighed ? sum / (1000 * weighed) : null,
    estimatedKg: weighed && weighed === members.length ? sum / 1000 : null,
    gainKgDay: pairs ? gain / (1000 * pairs) : null,
    oldest: weighed ? new Date(first * DAY).toISOString() : null,
    latest: weighed ? new Date(last * DAY).toISOString() : null,
  };
}

export function composition(members: Animal[]) {
  const females = members.filter((a) => a.sex === "F").length;
  const distribution = new Map(counts(members, "phase"));
  const byPhase = [...phases, "Sem informação"].flatMap(
    (label): [string, number][] =>
      distribution.has(label) ? [[label, distribution.get(label)!]] : [],
  );
  const known = byPhase.filter(([name]) => name !== "Sem informação");
  const phase = !members.length
    ? "Sem animais"
    : !known.length
      ? "Sem informação"
      : known.length > 1
        ? "Misto"
        : known[0][0];
  return {
    byPhase,
    byCategory: counts(members, "category"),
    bySex: [
      ["Fêmeas", females],
      ["Machos", members.length - females],
    ] as [string, number][],
    phase:
      known.length && known.length !== byPhase.length
        ? phase + " · parcial"
        : phase,
  };
}

// Indicadores sempre sobre a mesma revisão. A projeção local fica à parte
// para consulta das pendências, sem antecipar o resultado da sincronização.
export function lotReport(base: Snapshot, scope: Scope) {
  if (!canStore(scope, "lots") || !canStore(scope, "movements")) return null;
  const weights = canStore(scope, "weights") ? weightIndex(base.weights) : null;
  const byLot = new Map<string, Animal[]>();
  let unassigned = 0;
  for (const animal of herd(base)) {
    if (animal.status !== "active") continue;
    if (!animal.lot) {
      unassigned++;
      continue;
    }
    const members = byLot.get(animal.lot.id) ?? [];
    members.push(animal);
    byLot.set(animal.lot.id, members);
  }
  const lots = new Map(
    base.lots
      .filter((l) => l.active)
      .map(({ id }) => {
        const members = byLot.get(id) ?? [];
        return [
          id,
          {
            size: members.length,
            ...composition(members),
            weights: weights ? weightSummary(members, weights) : null,
          },
        ];
      }),
  );
  return { lots, unassigned };
}
export type LotSummary = ReturnType<typeof composition> & {
  size: number;
  weights: ReturnType<typeof weightSummary> | null;
};
