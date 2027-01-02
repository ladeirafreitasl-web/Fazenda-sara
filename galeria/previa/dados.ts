import { demoBase } from "@/features/dashboard/demoHerd";
// Amostra visual da etapa 08.4. Nunca abre o cofre nem carrega dados do aparelho.
import {
  snapshotSchema,
  reviewSchema,
  type Scope,
  type Session,
} from "@/domain/field";
import type { Payload } from "@/data/local/vault";

const uid = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const data = (dias: number) =>
  new Date(Date.now() - dias * 86400000).toISOString();
const base = snapshotSchema.parse(demoBase);
if (import.meta.env.VITE_PREVIA_INTEGRADA) {
  base.lots.forEach((l, i) =>
    Object.assign(l, {
      version: "1",
      opened_at: data(110),
      closed_at: l.active ? null : data(35),
      created_by: uid(71),
      purpose: ["Cria e recria", "Recria", "Terminação", "Descanso da área"][i],
      category: [null, "Novilhas", "Bois", null][i],
      phase: [null, "Recria", "Engorda", null][i],
      description: [
        "Acompanhamento de matrizes e jovens",
        "Acompanhamento do crescimento",
        "Grupo de terminação a pasto",
        "Grupo anterior",
      ][i],
      notes: null,
    }),
  );
  base.weights.push({
    animal_id: uid(6),
    id: uid(890),
    occurred_at: data(55),
    weight_kg: "481",
  });
  // Uma ficha por situação, incluindo a data legada sem precisão de D-102.
  const births = [
    { date_precision: "exact" },
    {},
    { date_precision: "estimated" },
    {
      date_precision: "approximate",
      born_on: null,
      approx_age_months: 14,
      age_reference_on: data(65).slice(0, 10),
    },
    { date_precision: "unknown", born_on: null },
    { date_precision: "estimated" },
  ];
  births.forEach((birth, i) => {
    Object.assign(base.animals[i], birth);
    Object.assign(base.records[i], birth);
  });
  // Cenários de identificação exclusivos do HTML autocontido.
  const since = data(52);
  base.tags[0].since = since;
  base.tags[0].op_id = uid(810);
  base.tags.push(
    {
      animal_id: uid(1),
      kind: "ear_tag",
      value: "ANT-101",
      since: data(95),
      until: since,
      op_id: uid(30),
    },
    {
      animal_id: uid(1),
      kind: "chip",
      value: "000101",
      since: data(42),
      until: null,
      op_id: uid(811),
    },
  );
  base.identity_events = [
    {
      animal_id: uid(1),
      type: "ear_tag",
      action: "replace",
      previous: "ANT-101",
      value: "D-101",
      version: "3",
      at: since,
      actor_id: uid(71),
      op_id: uid(810),
    },
    {
      animal_id: uid(1),
      type: "chip",
      action: "assign",
      previous: null,
      value: "000101",
      version: "4",
      at: base.tags.at(-1)!.since,
      actor_id: uid(71),
      op_id: uid(811),
    },
  ];
  base.weights.push(
    ...[
      ["80", "455.25"],
      ["65", "468"],
      ["45", "464.75"],
    ].map(([days, weight_kg], i) => ({
      id: uid(820 + i),
      animal_id: uid(1),
      weight_kg,
      occurred_at: data(Number(days)),
    })),
  );
  base.animals[0].version = "9";
}
export const dados: Payload = {
  base,
  outbox: [],
  conflicts: [],
  lastSeen: 0,
  permit: "",
};
export const propriedade = import.meta.env.VITE_PREVIA_INTEGRADA
  ? "Agropecuária Vale das Araras"
  : "Vale das Araras · Demonstração";
export const escopo: Scope = {
  property_id: uid(70),
  actor_id: uid(71),
  device_id: uid(72),
  access_revision: "1.1.1",
  owner: true,
  valid_until: 0,
  permissions: [
    "animals.edit",
    "lots.edit",
    "lots.close",
    "lots.reopen",
    "animals.exit",
    ...["animals", "identifications", "weights", "lots", "movements"].flatMap(
      (tipo) => ["read", "offline", "create"].map((acao) => tipo + "." + acao),
    ),
  ],
};
export const sessao: Session = {
  actor_id: escopo.actor_id,
  device_id: escopo.device_id,
  csrf: "",
  properties: [{ id: escopo.property_id, name: propriedade }],
};

// Adaptador restrito ao empacotamento desta prévia sem servidor.
export async function request(path: string) {
  if (path === "farm")
    return {
      name: propriedade,
      owner: "Titular de demonstração",
      version: "1",
      detail: {
        managers: "Equipe de teste",
        location: "Área de demonstração",
        area: "",
        productive: "",
        capacity: "",
        production: "Ciclo completo",
        notes: "Amostra isolada para avaliação visual.",
        units: ["Pasto", "Piquete", "Curral"].map((kind) => ({
          kind,
          name: kind + " de teste",
          area: "",
          capacity: "",
        })),
        documents: ["Documento de exemplo"],
      },
    };
  if (path === "team")
    return {
      catalog: escopo.permissions,
      members: [
        {
          id: uid(80),
          name: "Funcionário de demonstração",
          active: true,
          revision: "1",
          permissions: ["animals.read", "animals.offline", "weights.read"],
        },
      ],
    };
  throw Error("A prévia permite apenas consulta.");
}
export function transport(): never {
  throw Error("Não há servidor na prévia.");
}

// Cenários sintéticos do HTML integrado. Não fazem parte do bundle operacional.
export function demoReviews(): Payload {
  const issues = [
    {
      kind: "weights",
      reason: "version",
      data: {
        id: uid(301),
        animal_id: uid(4),
        base_version: "3",
        method: "manual",
        source_ref: null,
        weight_kg: "306.125",
      },
    },
    {
      kind: "movements",
      reason: "version",
      data: {
        id: uid(302),
        animal_id: uid(6),
        base_version: "3",
        from_lot_id: uid(22),
        to_lot_id: uid(21),
        reason: "Mudança de piquete · exemplo",
      },
    },
    ...[0, 1].map((i) => {
      const {
        sex,
        born_on,
        entered_on,
        exit_on,
        reason,
        breed,
        origin,
        phase,
        category,
        sire,
        dam,
      } = base.records[i];
      return {
        kind: "edit",
        reason: i ? "integrity" : "version",
        data: {
          id: uid(i + 1),
          base_version: i ? "4" : "3",
          sex,
          born_on,
          entered_on,
          exit_on,
          reason,
          breed,
          origin,
          phase,
          category: i ? category : "Vaca",
          sire,
          dam,
          tag: i ? "D-104" : null,
        },
      };
    }),
  ];
  return {
    ...dados,
    lastSync: Date.now() - 360000,
    reviews: issues.map(({ kind, data: detail, reason }, i) =>
      reviewSchema.parse({
        command: {
          kind,
          data: detail,
          schema_version: 1,
          op_id: uid(201 + i),
          property_id: escopo.property_id,
          actor_id:
            i % 2 ? escopo.actor_id : "a0d40021-0000-4000-8000-000000000073",
          device_id: i % 2 ? escopo.device_id : uid(74),
          access_revision: "1.1.1",
          occurred_at: data(8 + i),
          depends_on: null,
        },
        reason,
        blocker: null,
        submitted: data(1),
        decision: null,
      }),
    ),
  };
}
