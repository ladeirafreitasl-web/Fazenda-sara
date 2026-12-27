import { birthFields, currentMonths, type Birth } from "@/domain/birth";
import { principalTags } from "../../domain/identification";
import { phases, type Snapshot, type RecordInput } from "../../domain/field";

export { ageMonths } from "@/domain/birth";
export const day = () => new Date().toISOString().slice(0, 10);
export const date = (value?: string | null) =>
  value ? value.slice(0, 10).split("-").reverse().join("/") : "Não informado";
export const sexName = (s: string) => (s === "F" ? "Fêmea" : "Macho");
export const birthLabels = {
  exact: "Data exata",
  estimated: "Data estimada",
  approximate: "Idade aproximada",
  unknown: "Desconhecido",
  legacy: "Precisão não informada",
};
export function birthMode(b: Birth) {
  return b.date_precision ?? (b.born_on ? "legacy" : "unknown");
}
export function monthText(n: number) {
  return n + (n === 1 ? " mês" : " meses");
}
export function ageReference(b: Birth) {
  return b.approx_age_months != null && b.age_reference_on
    ? monthText(b.approx_age_months) + " em " + date(b.age_reference_on)
    : null;
}
export function birthText(b: Birth) {
  if (b.date_precision === "approximate")
    return "Idade aproximada · " + ageReference(b);
  return b.born_on
    ? date(b.born_on) +
        " · " +
        birthLabels[birthMode(b)].toLocaleLowerCase("pt-BR")
    : "Desconhecido";
}
export function ageText(a: Animal) {
  if (a.months === null) return "Idade desconhecida";
  const text = monthText(a.months);
  return a.date_precision === "estimated" || a.date_precision === "approximate"
    ? "≈ " + text
    : text;
}
export function herd(snapshot: Snapshot, today = day()) {
  const current = new Map(snapshot.records.map((r) => [r.animal_id, r]));
  const primary = principalTags(snapshot);
  const tags = new Map(
    snapshot.tags
      .filter((t) => t.kind === "ear_tag" && !t.until)
      .map((t) => [t.animal_id, t.value]),
  );
  const identifiers = new Map<string, string[]>();
  for (const t of snapshot.tags) {
    const items = identifiers.get(t.animal_id) ?? [];
    items.push(t.value);
    identifiers.set(t.animal_id, items);
  }
  const lots = new Map(snapshot.lots.map((l) => [l.id, l]));
  const moves = new Map(snapshot.moves.map((m) => [m.animal_id, m.to_lot_id]));
  return snapshot.animals.map((a) => {
    const record = current.get(a.id);
    const tag = tags.get(a.id);
    const principal = primary.get(a.id);
    return {
      ...a,
      record,
      tag,
      principal,
      label: principal?.value ?? a.id.slice(0, 8).toUpperCase(),
      lot: lots.get(moves.get(a.id) ?? ""),
      months: currentMonths(a, today),
      search: [a.id, ...(identifiers.get(a.id) ?? [])].join(" ").toLowerCase(),
    };
  });
}
export type Animal = ReturnType<typeof herd>[number];
export function recordOf(a?: Animal): RecordInput {
  const r = a?.record;
  return {
    sex: a?.sex ?? "F",
    born_on: a?.born_on ?? null,
    ...(a ? birthFields(a) : {}),
    entered_on: r?.entered_on ?? (a ? "" : day()),
    sire: r?.sire ?? null,
    dam: r?.dam ?? null,
    origin: r?.origin ?? null,
    category: r?.category ?? null,
    phase: r?.phase ?? null,
    breed: r?.breed ?? null,
    tag: null,
    exit_on: null,
    reason: null,
  };
}
export function counts(animals: Animal[], key: "category" | "phase") {
  const map = new Map<string, number>();
  for (const a of animals) {
    const label = a.record?.[key] ?? "Sem informação";
    map.set(label, (map.get(label) ?? 0) + 1);
  }
  return Array.from(map).sort((a, b) => b[1] - a[1]);
}
export function indicators(snapshot: Snapshot) {
  const list = herd(snapshot);
  const active = list.filter((a) => a.status === "active");
  return {
    total: list.length,
    active: active.length,
    entries: snapshot.records.filter((r) => r.action === "register").length,
    exits: list.filter((a) => a.status === "closed").length,
    lots: snapshot.lots.filter((l) => l.active).length,
    categories: counts(active, "category"),
    phases: counts(active, "phase"),
  };
}
export const options = (items: (string | null | undefined)[]) =>
  Array.from(new Set(items.filter((v): v is string => !!v))).sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );

export function phaseTotals(stats: ReturnType<typeof indicators>) {
  const totals = new Map<string, number>(phases.map((name) => [name, 0]));
  for (const [name, count] of stats.phases) totals.set(name, count);
  return [...totals];
}
export function panelTotals(base: Snapshot, showLots: boolean) {
  const stats = indicators(base);
  return {
    phases: phaseTotals(stats),
    lots: showLots ? stats.lots : null,
    revision: base.seq,
  };
}
export type PanelTotals = ReturnType<typeof panelTotals>;
