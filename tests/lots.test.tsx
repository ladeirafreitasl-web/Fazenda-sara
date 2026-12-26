// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  fireEvent,
  within,
} from "@testing-library/react";
import { type Snapshot, type Scope } from "../src/domain/field";
import { type Payload } from "../src/data/local/vault";
import {
  lotReport,
  weightIndex,
  weightSummary,
} from "../src/features/field/lotIndicators";
import { herd } from "../src/features/field/herd";
import { Lots } from "../src/features/field/Lots";

afterEach(cleanup);
const permissions = [
  "animals",
  "weights",
  "lots",
  "movements",
  "identifications",
].flatMap((r) => [r + ".read", r + ".offline"]);
const scope: Scope = {
  property_id: "farm",
  actor_id: "staff",
  device_id: "device",
  access_revision: "1.1.1",
  owner: false,
  valid_until: 0,
  permissions,
};
const a = {
  id: "a",
  sex: "F",
  version: "1",
  status: "active",
  born_on: null,
} as const;
const lot = { id: "L1", code: "L1", name: "Lote A", active: true };
const entry = {
  id: "m1",
  animal_id: "a",
  from_lot_id: null,
  to_lot_id: "L1",
  reason: "Entrada",
  at: "2023-08-10T12:00:00Z",
};
const weight = (
  animal_id: string,
  weight_kg: string,
  day: string,
  time = "12:00:00Z",
) => ({
  id: crypto.randomUUID(),
  animal_id,
  weight_kg,
  occurred_at: day + "T" + time,
});
const base: Snapshot = {
  seq: "7",
  animals: [
    a,
    { ...a, id: "b", sex: "M" },
    { ...a, id: "c" },
    { ...a, id: "d", status: "closed" },
  ],
  tags: [
    {
      animal_id: "a",
      kind: "ear_tag",
      value: "BR-18",
      since: entry.at,
      until: null,
    },
  ],
  lots: [lot, { ...lot, id: "L2", code: "L2", name: "Lote B" }],
  moves: [
    entry,
    { ...entry, id: "m2", animal_id: "b" },
    { ...entry, id: "m3", animal_id: "d" },
  ],
  records: [],
  weights: [
    weight("a", "310.750", "2023-08-11"),
    weight("a", "310", "2023-08-11", "08:00:00Z"),
    weight("a", "300.250", "2023-08-01"),
    weight("a", "150", "2022-08-10"),
    weight("b", "400", "2023-08-12"),
    weight("b", "404", "2023-08-10"),
    weight("c", "800", "2023-08-18"),
    weight("d", "900", "2023-08-15"),
  ],
};
it("calcula sobre ativos, uma última medida por dia e duas datas por animal, sem ponderar pelos dias", () => {
  const report = lotReport(base, scope)!;
  expect(report.unassigned).toBe(1);
  const result = report.lots.get(lot.id)!;
  expect(result.size).toBe(2);
  expect(result.bySex).toEqual([
    ["Fêmeas", 1],
    ["Machos", 1],
  ]);
  expect(result.byPhase).toEqual([["Sem informação", 2]]);
  expect(result.byCategory).toEqual([["Sem informação", 2]]);
  expect(result.weights).toMatchObject({
    weighed: 2,
    pairs: 2,
    missing: 0,
    averageKg: 355.375,
    estimatedKg: 710.75,
    oldest: "2023-08-11T00:00:00.000Z",
    latest: "2023-08-12T00:00:00.000Z",
  });
  expect(result.weights?.gainKgDay).toBeCloseTo((1.05 - 2) / 2, 10);
  expect(report.lots.get("L2")).toMatchObject({
    size: 0,
    weights: {
      averageKg: null,
      gainKgDay: null,
      estimatedKg: null,
      latest: null,
    },
  });
});
it("não extrapola com cobertura parcial nem confunde fusos, empate de valores divergentes ou ausência com zero", () => {
  const weights = [
    weight("a", "200", "2021-01-01", "23:15:00-03:00"),
    weight("a", "210", "2021-01-02", "02:30:00Z"),
    weight("a", "220", "2021-01-03"),
    weight("a", "225", "2021-01-03"),
    weight("b", "0", "2021-01-01"),
    weight("b", "-23", "2021-01-02"),
    weight("b", "500", "2099-01-01"),
    weight("b", "520", "inválido"),
  ];
  const result = weightSummary(
    herd(base).slice(0, 2),
    weightIndex(weights, Date.UTC(2024, 0, 1)),
  );
  expect(result).toMatchObject({
    weighed: 1,
    pairs: 0,
    missing: 1,
    averageKg: 210,
    estimatedKg: null,
    gainKgDay: null,
  });
});
it("atualiza o lote de destino, considera GMD zero e mantém o histórico anterior à entrada", () => {
  const moved = {
    ...base,
    moves: [
      ...base.moves,
      {
        ...entry,
        id: "m4",
        from_lot_id: "L1",
        to_lot_id: "L2",
        at: "2023-08-13T00:00:00Z",
      },
    ],
    weights: [...base.weights, weight("a", "310.750", "2023-08-14")],
  };
  const result = lotReport(moved, scope)!;
  expect(result.lots.get("L1")?.size).toBe(1);
  expect(result.lots.get("L2")?.weights).toMatchObject({
    gainKgDay: 0,
    pairs: 1,
    estimatedKg: 310.75,
  });
});
it.each([
  "animals.read",
  "lots.offline",
  "movements.read",
  "movements.offline",
])("bloqueia a composição sem %s", (denied) => {
  expect(
    lotReport(base, {
      ...scope,
      permissions: permissions.filter((p) => p !== denied),
    }),
  ).toBeNull();
});
function show(denied: string[]) {
  const data: Payload = {
    base,
    outbox: [],
    conflicts: [],
    permit: "",
    lastSeen: 0,
  };
  const save = vi.fn();
  render(
    <Lots
      scope={{
        ...scope,
        permissions: permissions.filter((p) => !denied.includes(p)),
      }}
      data={data}
      view={base}
      animals={herd(base)}
      current={lot}
      open={vi.fn()}
      select={vi.fn()}
      busy={false}
      save={save}
    />,
  );
  return save;
}
it("sem acesso aos movimentos não revela integrantes, totais ou histórico", () => {
  show(["movements.offline"]);
  screen.getByText(/Sem acesso às movimentações/);
  expect(screen.queryByRole("button", { name: "Animais" })).toBeNull();
  expect(screen.queryByText("BR-18")).toBeNull();
});
it("consulta restrita não mostra nem permite buscar brinco, peso ou cobertura nem gravar", () => {
  const save = show(["identifications.read", "weights.offline"]);
  expect(screen.queryByText("355,375")).toBeNull();
  expect(screen.queryByText("Cobertura")).toBeNull();
  expect(screen.queryByText("Novo lote")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Animais" }));
  const list = within(document.querySelector(".ledger")! as HTMLElement);
  expect(list.queryByText("BR-18")).toBeNull();
  fireEvent.change(list.getByRole("searchbox"), { target: { value: "BR-18" } });
  list.getByText("Nenhum animal corresponde à busca.");
  fireEvent.click(screen.getByRole("button", { name: "Movimentações" }));
  expect(screen.queryByText("BR-18")).toBeNull();
  expect(save).not.toHaveBeenCalled();
});
