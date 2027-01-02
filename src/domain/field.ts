import { groupHeader, groupData } from "./group";
import { lotSchema, lotEvent, lotChange, phases } from "./lot";
import { birthSchema, validBirth, validRecordBirth } from "./birth";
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
export { phases };
const nullableText = z.string().min(1).max(80).nullable();
const profile = {
  ...birthSchema.shape,
  sex,
  entered_on: z.iso.date(),
  exit_on: z.iso.date().nullable(),
  reason: z.string().min(1).max(120).nullable(),
  breed: nullableText,
  category: nullableText,
  phase: z.enum(phases).nullable(),
  origin: z.string().min(1).max(120).nullable(),
  sire: id.nullable(),
  dam: id.nullable(),
};
export const recordInput = z
  .strictObject({
    ...profile,
    tag: z
      .string()
      .regex(/^[A-Z0-9_-]{1,48}$/)
      .nullable(),
  })
  .refine(validRecordBirth);
export type RecordInput = z.infer<typeof recordInput>;
const action = z.enum(["register", "edit", "exit"]);
const instant = z.iso.datetime({ offset: true });
// Dados adicionais opcionais permitem abrir cópias cifradas da 09.1-B.
const author = { actor_id: z.uuid().nullable().optional() };
export const idTypes = [
  "ear_tag",
  "electronic",
  "chip",
  "alternative",
] as const;
const idKind = z.enum(idTypes);
const identityChange = z.strictObject({
  type: idKind,
  action: z.enum(["assign", "replace", "lost", "damaged", "primary"]),
  previous: recordInput.shape.tag,
  value: recordInput.shape.tag,
});
export type IdentityChange = z.infer<typeof identityChange>;
const record = z
  .strictObject({
    ...author,
    ...profile,
    animal_id: id,
    op_id: id,
    action,
    at: instant,
    version: seq,
  })
  .refine(validBirth);
const move = {
  id,
  animal_id: id,
  from_lot_id: id.nullable(),
  to_lot_id: id.nullable(),
  reason: z.string().min(1).max(240),
};
const extras = {
  identity_events: z
    .array(
      identityChange.extend({
        ...author,
        animal_id: id,
        op_id: id,
        version: seq,
        at: instant,
      }),
    )
    .max(10000)
    .optional(),
  records: z.array(record).max(10000).default([]),
  tags: z
    .array(
      z.strictObject({
        animal_id: id,
        kind: idKind,
        ...author,
        op_id: id.optional(),
        value: z.string(),
        since: instant,
        until: instant.nullable(),
      }),
    )
    .max(10000)
    .default([]),
  lots: z.array(lotSchema).max(2000).default([]),
  groups: z.array(groupHeader).max(10000).optional(),
  lot_events: z.array(lotEvent).max(10000).optional(),
  moves: z
    .array(z.strictObject({ ...move, ...author, at: instant }))
    .max(10000)
    .default([]),
};

export const snapshotSchema = z.strictObject({
  seq,
  ...extras,
  animals: z
    .array(
      z
        .strictObject({
          id,
          sex,
          ...birthSchema.shape,
          version: seq,
          status: z.enum(["active", "closed"]).default("active"),
        })
        .refine(validBirth),
    )
    .max(2000),
  weights: z
    .array(
      z.strictObject({
        ...measurement,
        ...author,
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
  z
    .strictObject({
      ...envelope,
      kind: z.literal("group_move"),
      data: groupData,
    })
    .refine((c) => c.op_id === c.data.id),
  z.strictObject({
    ...envelope,
    kind: z.literal("lot_change"),
    data: lotChange,
  }),
  z.strictObject({
    ...envelope,
    kind: z.literal("identifications"),
    data: identityChange
      .extend({ id, animal_id: id, base_version: seq })
      .refine(
        (d) =>
          (d.action === "assign") === (d.previous === null) &&
          (d.action === "assign" || d.action === "replace") ===
            (d.value !== null),
      ),
  }),
  z.strictObject({
    ...envelope,
    kind: action,
    data: recordInput.safeExtend({ id, base_version: seq.nullable() }),
  }),
  z.strictObject({
    ...envelope,
    kind: z.literal("movements"),
    data: z.strictObject({ ...move, base_version: seq }),
  }),
  z.strictObject({
    ...envelope,
    kind: z.literal("lots"),
    data: z.strictObject({
      id,
      name: z.string().trim().min(1).max(100),
      code: z.string().regex(/^[A-Z0-9_-]{1,32}$/),
    }),
  }),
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
export const fileSchema = z.strictObject({
  cmd: commandSchema,
  blocker: id.nullable(),
});
export const keepSchema = z.strictObject({
  p: z.uuid(),
  revision,
  op: id,
  expected_seq: seq,
  explanation: z.string().trim().min(5).max(300),
});
export type KeepRequest = z.infer<typeof keepSchema>;
export const reviewSchema = z.strictObject({
  command: commandSchema,
  reason: z.string(),
  blocker: id.nullable(),
  submitted: instant,
  decision: z
    .strictObject({ by: z.uuid(), at: instant, seq, note: z.string().max(300) })
    .nullable(),
});
export type Review = z.infer<typeof reviewSchema>;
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
export function canStore(
  scope: Scope,
  kind: "animals" | "weights" | "identifications" | "lots" | "movements",
) {
  return [
    "animals.read",
    "animals.offline",
    kind + ".read",
    kind + ".offline",
  ].every((right) => scope.permissions.includes(right));
}
