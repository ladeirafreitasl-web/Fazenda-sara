// Amostra visual da etapa 08.4. Nunca abre o cofre nem carrega dados do aparelho.
import {
  snapshotSchema,
  reviewSchema,
  phases,
  type Scope,
  type Session,
} from "@/domain/field";
import type { Payload } from "@/data/local/vault";

const uid = (n: number) =>
  "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const amostra = [
  ["D-101", "F", "Nelore", "Matriz", 0, 1880, "487.5"],
  ["D-102", "M", "Angus", "Reprodutor", 0, 2130, "745"],
  ["D-103", "F", "Cruzada", "Bezerra", 0, 150, "156"],
  ["D-104", "F", "Nelore", "Novilha", 1, 475, "310.25"],
  ["D-105", "M", "Angus", "Garrote", 1, 491, "333"],
  ["D-106", "M", "Nelore", "Boi", 2, 838, "524"],
] as const;

const data = (dias: number) =>
  new Date(Date.now() - dias * 86400000).toISOString();
const lots = phases.map((fase, i) => ({
  id: uid(20 + i),
  code: "D0" + (i + 1),
  name: fase + " · teste",
  active: true,
}));
const animals = amostra.map((a, i) => ({
  id: uid(i + 1),
  sex: a[1],
  version: "4",
  born_on: data(a[5]).slice(0, 10),
}));
const base = snapshotSchema.parse({
  animals,
  lots,
  seq: "24",
  tags: amostra.map(([value], i) => ({
    animal_id: animals[i].id,
    kind: "ear_tag",
    value,
    since: data(95),
    until: null,
  })),
  records: amostra.map((a, i) => ({
    animal_id: animals[i].id,
    op_id: uid(30 + i),
    at: data(95),
    action: "register",
    version: "1",
    sex: a[1],
    breed: a[2],
    category: a[3],
    // Apenas o HTML de encerramento exemplifica uma ficha sem fase informada.
    phase:
      import.meta.env.VITE_PREVIA_FINAL && a[0] === "D-105"
        ? null
        : phases[a[4]],
    origin: "Entrada demonstrativa",
    born_on: animals[i].born_on,
    entered_on: data(95).slice(0, 10),
    dam: i === 2 ? uid(1) : null,
    sire: i === 2 ? uid(2) : null,
    exit_on: null,
    reason: null,
  })),
  moves: amostra.map((a, i) => ({
    id: uid(40 + i),
    animal_id: animals[i].id,
    from_lot_id: null,
    to_lot_id: lots[a[4]].id,
    reason: "Entrada no lote de demonstração",
    at: data(90),
  })),
  weights: amostra.flatMap((a, i) =>
    [5, 30].map((dias, j) => ({
      id: uid(50 + i * 2 + j),
      animal_id: animals[i].id,
      occurred_at: data(dias),
      weight_kg: String(Number(a[6]) - 12 * j),
    })),
  ),
});
// Apenas no arquivo de avaliação 09.1-A. Mantém o painel sintético separado.
if (import.meta.env.VITE_PREVIA_LOTES) {
  base.lots.forEach((lot, i) => {
    lot.name = ["Cedro", "Ipê", "Porteira"][i];
  });
  base.lots.push({ id: uid(23), name: "Baixada", code: "D04", active: false });
  // D01 tem fases mistas, D02 tem pesos incompletos e D03 ficou vazio.
  base.moves[2].to_lot_id = lots[1].id;
  base.moves[3].to_lot_id = lots[0].id;
  base.moves.push({
    id: uid(49),
    animal_id: uid(6),
    at: data(12),
    from_lot_id: lots[2].id,
    to_lot_id: lots[0].id,
    reason: "Transferência de demonstração",
  });
  base.weights = base.weights.filter(
    (w) => w.animal_id !== uid(5) && w.id !== uid(55) && w.id !== uid(57),
  );
  base.weights.find((w) => w.id === uid(51))!.weight_kg = "477.5";
  base.weights.find((w) => w.id === uid(53))!.weight_kg = "725";
  base.weights.find((w) => w.id === uid(61))!.weight_kg = "501";
  base.weights.find((w) => w.id === uid(56))!.occurred_at = data(10);
  snapshotSchema.parse(base);
}
export const dados: Payload = {
  base,
  outbox: [],
  conflicts: [],
  lastSeen: 0,
  permit: "",
};
export const propriedade = "Vale das Araras · Demonstração";
export const escopo: Scope = {
  property_id: uid(70),
  actor_id: uid(71),
  device_id: uid(72),
  access_revision: "1.1.1",
  owner: true,
  valid_until: 0,
  permissions: [
    "animals.edit",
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
