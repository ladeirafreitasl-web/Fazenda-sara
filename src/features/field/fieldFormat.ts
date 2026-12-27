import type { Snapshot } from "../../domain/field";

export const integer = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 0,
}).format;
const weight = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
export const kg = (n: number | null) => (n === null ? "—" : weight.format(n));
const dailyGain = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
export function gainText(n: number) {
  if (n !== 0 && Math.abs(n) < 0.0005) return n > 0 ? "< 0,001" : "> −0,001";
  return dailyGain.format(n);
}
export const heads = (n: number) =>
  n === 1 ? "1 animal" : integer(n) + " animais";

export function lotLabels(lots: Snapshot["lots"]) {
  const labels = new Map(lots.map((l) => [l.id, l.code + " · " + l.name]));
  return (id: string | null) =>
    id ? (labels.get(id) ?? "Lote " + id) : "Sem lote";
}

// Data civil usada tanto nos grupos quanto nos limites inclusivos dos filtros.
// A ausência do fuso nunca deve selecionar silenciosamente o relógio do aparelho.
export function movementClock(zone?: string): {
  label: string;
  day: (at: string) => string;
  time: (at: string) => string;
} {
  const timeZone = zone || "UTC";
  try {
    const day = new Intl.DateTimeFormat("sv-SE", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const time = new Intl.DateTimeFormat("pt-BR", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return {
      label: zone
        ? "Fuso da propriedade · " + zone
        : "UTC · fuso da propriedade indisponível",
      day: (at: string) => day.format(Date.parse(at)),
      time: (at: string) => time.format(Date.parse(at)),
    };
  } catch (error) {
    if (!(error instanceof RangeError) || !zone) throw error;
    return movementClock();
  }
}

export function newestWeights(weights: Snapshot["weights"]) {
  return [...weights].sort(
    (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at),
  );
}
