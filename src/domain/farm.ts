import { z } from "zod";
const numberText = z.string().regex(/^([0-9]{1,9}([.][0-9]{1,3})?)?$/);
export const unitTypes = [
  "Divisão",
  "Pasto",
  "Piquete",
  "Curral",
  "Instalação",
] as const;
const text = z.string().max(2000);
const detail = z
  .strictObject({
    managers: text,
    location: text,
    area: numberText,
    productive: numberText,
    production: text,
    capacity: numberText,
    notes: text,
    units: z
      .array(
        z.strictObject({
          kind: z.enum(unitTypes),
          name: z.string().trim().min(1).max(100),
          area: numberText,
          capacity: numberText,
        }),
      )
      .max(150),
    documents: z.array(z.string().trim().min(1).max(200)).max(60),
  })
  .refine(
    (d) =>
      !d.area || (Number(d.area) > 0 && Number(d.productive) <= Number(d.area)),
  );
const name = z.string().trim().min(1).max(160);
const version = z.string().regex(/^\d{1,19}$/);
export const farmSchema = z.strictObject({
  name,
  owner: z.string(),
  version,
  detail: detail.nullable(),
});
export const saveFarmSchema = z.strictObject({
  p: z.uuid(),
  farm_name: name,
  expected: version,
  detail,
});
export type Farm = z.infer<typeof farmSchema>;
export type FarmDetail = z.infer<typeof detail>;
