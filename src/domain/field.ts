import { z } from "zod";

const id = z.uuidv4();
const seq = z.string().regex(/^\d{1,19}$/);
const revision = z.string().regex(/^\d+\.\d+\.\d+$/);
const sex = z.enum(["F", "M"]);
const weight = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,3})?$/)
  .refine((value) => Number(value) > 0);
const animal = { id, sex, born_on: z.iso.date().nullable() };
const measurement = { id, animal_id: id, weight_kg: weight };
const identity = {
  actor_id: z.uuid(),
  device_id: id,
  property_id: z.uuid(),
  access_revision: revision,
};
export const scopeSchema = z.strictObject({
  ...identity,
  valid_until: z.int().positive(),
  owner: z.boolean(),
  permissions: z.array(z.string()),
});
export type Scope = z.infer<typeof scopeSchema>;
export const snapshotSchema = z.strictObject({
  seq,
  animals: z.array(z.strictObject({ ...animal, version: seq })).max(2000),
  weights: z
    .array(
      z.strictObject({
        ...measurement,
        occurred_at: z.iso.datetime({ offset: true }),
      }),
    )
    .max(5000),
});
export type Snapshot = z.infer<typeof snapshotSchema>;
const envelope = {
  ...identity,
  schema_version: z.literal(1),
  op_id: id,
  occurred_at: z.iso.datetime({ precision: 3 }),
  depends_on: id.nullable(),
};
export const commandSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    ...envelope,
    kind: z.literal("animals"),
    data: z.strictObject(animal),
  }),
  z.strictObject({
    ...envelope,
    kind: z.literal("weights"),
    data: z.strictObject({
      ...measurement,
      base_version: seq,
      method: z.enum(["manual", "scale"]),
      source_ref: z.string().trim().min(1).max(96).nullable(),
    }),
  }),
]);
export type Command = z.infer<typeof commandSchema>;
export const receiptSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("applied"), op_id: id, id, seq }),
  z.strictObject({
    status: z.literal("conflict"),
    op_id: id,
    id: id.optional(),
    seq: z.null().optional(),
    reason: z.string().optional(),
  }),
]);
export const loginSchema = z.strictObject({
  code: z
    .string()
    .regex(/^[A-Za-z0-9]{8,20}$/)
    .toUpperCase(),
  password: z.string().min(1).max(256),
  device_id: id,
  otp: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});
export const sessionSchema = z.strictObject({
  actor_id: z.uuid(),
  device_id: id,
  csrf: z.string().min(32),
  properties: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
});
export type Session = z.infer<typeof sessionSchema>;
export const propertySchema = z.strictObject({ p: z.uuid() });
export const pullSchema = propertySchema.extend({ revision });
const permissions = z.array(z.string().min(1).max(48)).max(20);
export const teamSchema = z.strictObject({
  catalog: permissions,
  members: z.array(
    z.strictObject({
      id: z.uuid(),
      revision: seq,
      name: z.string(),
      active: z.boolean(),
      permissions,
    }),
  ),
});
export const updateSchema = propertySchema.extend({
  member: z.uuid(),
  revision: seq,
  enabled: z.boolean(),
  capabilities: permissions,
});
export const permitIssuer = "vale-das-araras:campo";
export const permitAudience = "vale-das-araras:cofre";
export const permitKeyId = "campo-1";
export function canStore(scope: Scope, kind: Command["kind"]) {
  return [
    "animals.read",
    "animals.offline",
    kind + ".read",
    kind + ".offline",
  ].every((right) => scope.permissions.includes(right));
}
