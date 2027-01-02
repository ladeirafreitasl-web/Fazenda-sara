import { type Scope, type Snapshot, canStore } from "@/domain/field";
import type { GroupPlan } from "@/domain/group";
import { herd, type Animal } from "./herd";
import { validReadings, weightIndex } from "./lotIndicators";

export const unassigned = "none";
export const originOf = (a: Animal) => a.lot?.id ?? unassigned;
export const emptyFilter = {
  query: "",
  sex: "",
  minAge: "",
  maxAge: "",
  minWeight: "",
  maxWeight: "",
  category: "",
  phase: "",
  missing: "",
};
export type Filter = typeof emptyFilter;
export function selectableRows(base: Snapshot, scope: Scope) {
  const index = canStore(scope, "weights") ? weightIndex(base.weights) : null;
  const tags = canStore(scope, "identifications");
  const animals = herd(
    tags ? base : { ...base, tags: [], identity_events: [] },
  );
  return animals
    .filter((a) => a.status === "active")
    .map((a) => {
      const reading = validReadings(index?.get(a.id))[0]?.[1];
      return {
        a,
        weight: reading?.grams ? reading.grams / 1000 : null,
        at: reading?.at,
      };
    })
    .sort((a, b) =>
      a.a.label.localeCompare(b.a.label, "pt-BR", { numeric: true }),
    );
}
type Row = ReturnType<typeof selectableRows>[number];
const number = (s: string) => Number(s.replace(",", "."));
function between(n: number | null, min: string, max: string) {
  return (
    (!min || (n !== null && n >= number(min))) &&
    (!max || (n !== null && n <= number(max)))
  );
}
export function filterProblem(f: Filter) {
  for (const [min, max, age] of [
    [f.minAge, f.maxAge, true],
    [f.minWeight, f.maxWeight, false],
  ] as const) {
    if (
      [min, max].some(
        (v) => v && !(age ? /^\d+$/ : /^\d+([,.]\d{1,3})?$/).test(v),
      )
    )
      return "Use meses inteiros e pesos positivos com até três casas decimais.";
    if (min && max && number(min) > number(max))
      return "O mínimo precisa ser menor ou igual ao máximo.";
  }
}
export function matches({ a, weight }: Row, f: Filter) {
  return (
    a.search.includes(f.query.trim().toLowerCase()) &&
    (!f.sex || a.sex === f.sex) &&
    (!f.category || f.category === (a.record?.category ?? "Sem categoria")) &&
    (!f.phase || f.phase === (a.record?.phase ?? "Sem informação")) &&
    between(a.months, f.minAge, f.maxAge) &&
    between(weight, f.minWeight, f.maxWeight) &&
    (!f.missing || (f.missing === "age" ? a.months === null : weight === null))
  );
}
export function headcounts(rows: Row[]) {
  const totals = new Map<string, number>();
  for (const { a } of rows) {
    const key = originOf(a);
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  return totals;
}
export function makePlan(
  rows: Row[],
  picked: Row[],
  dest: Snapshot["lots"][number] | null,
  reason: string,
  notes: string,
): GroupPlan {
  const totals = headcounts(rows);
  return {
    members: picked.map(({ a }) => ({
      animal_id: a.id,
      from_lot_id: a.lot?.id ?? null,
      base_version: a.version,
    })),
    whole_lots: [...headcounts(picked)]
      .filter(([id, count]) => id !== unassigned && count === totals.get(id))
      .map(([id]) => id),
    to_lot_id: dest?.id ?? null,
    to_version: dest ? (dest.version ?? "1") : null,
    reason: reason.trim(),
    notes: notes.replace(/[\r\n]+/g, " ").trim() || null,
  };
}
