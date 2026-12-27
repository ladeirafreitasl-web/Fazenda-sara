// Amostra única de leitura do painel e da prévia. Nunca entra no cofre ou na fila.
import { phases, type Snapshot } from "@/domain/field";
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
const lots = ["Cedro", "Ipê", "Porteira"].map((name, i) => ({
  id: uid(20 + i),
  code: "D0" + (i + 1),
  name,
  active: true,
}));
const animals = amostra.map((a, i) => ({
  id: uid(i + 1),
  sex: a[1],
  version: "4",
  born_on: data(a[5]).slice(0, 10),
}));
const base: Snapshot = {
  animals: animals.map((a) => ({ ...a, status: "active" })),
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
    phase: a[0] === "D-105" ? null : phases[a[4]],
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
};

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
export const demoBase = base;
