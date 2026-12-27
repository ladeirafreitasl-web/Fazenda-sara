import { z } from "zod";

// A omissão mantém o conteúdo original da fila para o reenvio idempotente.
// Uma data legada continua sem precisão declarada.
const birthMetadata = {
  date_precision: z
    .enum(["exact", "estimated", "unknown", "approximate"])
    .nullable()
    .optional(),
  approx_age_months: z.int().min(0).max(2147483647).nullable().optional(),
  age_reference_on: z.iso.date().nullable().optional(),
};
export const birthSchema = z.object({
  born_on: z.iso.date().nullable(),
  ...birthMetadata,
});
export type Birth = z.infer<typeof birthSchema>;

export function validBirth(b: Birth) {
  const {
    date_precision: mode,
    approx_age_months: age,
    age_reference_on: ref,
  } = b;
  if (mode === "approximate")
    return b.born_on === null && age != null && ref != null;
  if (age != null || ref != null) return false;
  if (mode == null) return true;
  return mode === "unknown" ? b.born_on === null : b.born_on !== null;
}

export function validRecordBirth(b: Birth & { entered_on: string }) {
  if (b.date_precision == null)
    return (
      b.date_precision === undefined &&
      b.approx_age_months === undefined &&
      b.age_reference_on === undefined
    );
  return (!b.born_on || b.born_on <= b.entered_on) && validBirth(b);
}

export function birthFields(b: Birth) {
  return b.date_precision == null
    ? {}
    : {
        date_precision: b.date_precision,
        approx_age_months: b.approx_age_months ?? null,
        age_reference_on: b.age_reference_on ?? null,
      };
}

export function sameBirth(a: Birth, b: Birth) {
  return (
    a.born_on === b.born_on &&
    (a.date_precision ?? null) === (b.date_precision ?? null) &&
    (a.approx_age_months ?? null) === (b.approx_age_months ?? null) &&
    (a.age_reference_on ?? null) === (b.age_reference_on ?? null)
  );
}

// Regra vigente de meses completos por data civil UTC. Nunca retrocalcular um nascimento.
export function ageMonths(
  birth: string | null,
  today = new Date().toISOString().slice(0, 10),
) {
  if (!birth || birth > today) return null;
  const [y, m, d] = birth.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  return (y2 - y) * 12 + m2 - m - Number(d2 < d);
}
export function currentMonths(b: Birth, today: string) {
  if (b.date_precision !== "approximate") return ageMonths(b.born_on, today);
  const elapsed = ageMonths(b.age_reference_on ?? null, today);
  return elapsed === null || b.approx_age_months == null
    ? null
    : b.approx_age_months + elapsed;
}
