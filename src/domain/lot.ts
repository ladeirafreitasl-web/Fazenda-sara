import { z } from "zod";

export const phases = ["Cria", "Recria", "Engorda"] as const;
const text = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((v) => v.trim() === v && !/\p{Cc}/u.test(v));
const fields = {
  description: text(180).nullable(),
  purpose: text(80).nullable(),
  category: text(80).nullable(),
  phase: z.enum(phases).nullable(),
  notes: text(240).nullable(),
};
export const lotDetail = z.strictObject({ name: text(100), ...fields });
export type LotDetail = z.infer<typeof lotDetail>;
export const lotLabelsByField = {
  name: "Nome do lote",
  description: "Descrição",
  purpose: "Finalidade produtiva",
  category: "Categoria do lote",
  phase: "Fase do lote",
  notes: "Observações",
} as const;
export const lotKeys = Object.keys(lotLabelsByField) as (keyof LotDetail)[];
export const lotActions = {
  edit: "Edição",
  close: "Encerramento",
  reopen: "Reativação",
};
const version = z.string().regex(/^[1-9]\d{0,17}$/);
const instant = z.iso.datetime({ offset: true });
const id = z.uuidv4();
const reference = { id, base_version: version };
export const lotChange = z.discriminatedUnion("action", [
  z.strictObject({
    ...reference,
    action: z.literal("edit"),
    detail: lotDetail,
  }),
  z.strictObject({
    ...reference,
    action: z.enum(["close", "reopen"]),
    confirmed: z.literal(true),
    reason: text(240),
  }),
]);
export type LotChange = z.infer<typeof lotChange>;
// As cópias antigas não têm versão, datas ou características complementares.
export const lotSchema = z.strictObject({
  ...z.object(fields).partial().shape,
  id,
  name: z.string(),
  code: z.string(),
  active: z.boolean(),
  version: version.optional(),
  opened_at: instant.optional(),
  closed_at: instant.nullable().optional(),
  created_by: z.uuid().nullable().optional(),
});
export type Lot = z.infer<typeof lotSchema>;
const state = z.strictObject({
  name: z.string(),
  ...fields,
  active: z.boolean(),
  closed_at: instant.nullable(),
});
export const lotEvent = z.strictObject({
  lot_id: id,
  op_id: id,
  actor_id: z.uuid().nullable(),
  at: instant,
  recorded_at: instant,
  version,
  action: z.enum(["edit", "close", "reopen"]),
  reason: text(240).nullable(),
  before: state,
  after: state,
});
export type LotEvent = z.infer<typeof lotEvent>;
export function lotValues(l: Lot): LotDetail {
  return {
    name: l.name,
    description: l.description ?? null,
    purpose: l.purpose ?? null,
    category: l.category ?? null,
    phase: l.phase ?? null,
    notes: l.notes ?? null,
  };
}
export const nameKey = (s: string) =>
  s.trim().replace(/\s+/gu, " ").toLocaleLowerCase("pt-BR");
export const sameDetail = (a: LotDetail, b: LotDetail) =>
  lotKeys.every((k) => a[k] === b[k]);
export function lotIssue(lot: Lot, d: LotChange, lots: Lot[]) {
  if (d.id !== lot.id || lot.version !== d.base_version)
    return "Atualize o lote antes de continuar.";
  if (d.action !== "edit" && lot.active !== (d.action === "close"))
    return "A situação do lote mudou.";
  if (d.action === "edit" && sameDetail(lotValues(lot), d.detail))
    return "Altere ao menos um campo.";
  if (d.action === "reopen" || (d.action === "edit" && lot.active))
    return lotNameIssue(
      lot,
      d.action === "edit" ? d.detail.name : lot.name,
      lots,
    );
}
export function lotNameIssue(lot: Lot, name: string, lots: Lot[]) {
  if (lots.some((l) => l.id !== lot.id && l.code === lot.code))
    return "Código de lote em uso.";
  if (
    lots.some(
      (l) => l.id !== lot.id && l.active && nameKey(l.name) === nameKey(name),
    )
  )
    return "Nome em uso por outro lote ativo. Escolha outro nome antes de continuar.";
}
