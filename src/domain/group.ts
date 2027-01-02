import { z } from "zod";
const uuid = z.uuidv4();
const version = z.string().regex(/^[1-9]\d{0,17}$/);
const text = z
  .string()
  .min(1)
  .max(240)
  .refine((s) => s.trim() === s && !/\p{Cc}/u.test(s));
const member = z.strictObject({
  animal_id: uuid,
  base_version: version,
  from_lot_id: uuid.nullable(),
});
export const groupPlan = z
  .strictObject({
    members: z.array(member).min(1).max(2000),
    whole_lots: z.array(uuid).max(2000),
    to_lot_id: uuid.nullable(),
    to_version: version.nullable(),
    reason: text,
    notes: text.nullable(),
  })
  .refine(
    (d) =>
      new Set(d.members.map((m) => m.animal_id)).size === d.members.length &&
      d.members.every((m) => m.from_lot_id !== d.to_lot_id) &&
      (d.to_lot_id === null) === (d.to_version === null) &&
      new Set(d.whole_lots).size === d.whole_lots.length &&
      d.whole_lots.every((id) => d.members.some((m) => m.from_lot_id === id)),
  );
export type GroupPlan = z.infer<typeof groupPlan>;
export const groupData = groupPlan.safeExtend({ id: uuid });
export const groupHeader = z.strictObject({
  id: uuid,
  actor_id: z.uuid().nullable(),
  recorded_at: z.iso.datetime({ offset: true }),
  size: z.number().int().min(1).max(2000),
  notes: text.nullable(),
});
export type GroupHeader = z.infer<typeof groupHeader>;

// A entrada é uma sequência de UUIDs, independente da origem da seleção.
export function selectIds(
  previous: ReadonlySet<string>,
  ids: Iterable<string>,
  mode: "add" | "remove" | "replace",
) {
  const next = new Set(mode === "replace" ? [] : previous);
  for (const id of ids)
    if (mode === "remove") next.delete(id);
    else next.add(id);
  return next;
}
