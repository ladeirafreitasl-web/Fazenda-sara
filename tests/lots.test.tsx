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
import { movementClock } from "../src/features/field/fieldFormat";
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
function show(denied: string[], snapshot = base, timeZone?: string) {
  const data: Payload = {
    base: snapshot,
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
      timeZone={timeZone}
      view={snapshot}
      animals={herd(snapshot)}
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
  expect(list.queryByText(/310,75|11\/08\/2023/)).toBeNull();
  fireEvent.change(list.getByRole("searchbox"), { target: { value: "BR-18" } });
  list.getByText("Nenhum animal corresponde à busca.");
  fireEvent.click(screen.getByRole("button", { name: "Movimentações" }));
  expect(screen.queryByText("BR-18")).toBeNull();
  const m = screen.getByRole("searchbox", {
    name: "Buscar animal nas movimentações",
  });
  fireEvent.change(m, { target: { value: "BR-18" } });
  screen.getByText("Nenhuma movimentação corresponde aos filtros.");
  expect(save).not.toHaveBeenCalled();
});

const tab = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
it("exibe medidas em pt-BR sem arredondar os dados usados no cálculo", () => {
  show([]);
  const totals = within(document.querySelector(".lot-totals") as HTMLElement);
  for (const value of ["355,375", "710,75", "-0,475"]) totals.getByText(value);
  tab("Animais");
  const list = within(document.querySelector(".lot-members") as HTMLElement);
  list.getByText("310,75 kg");
  list.getByText("11/08/2023");
  list.getByText("400 kg");
  expect(list.queryByText("Lote A")).toBeNull();
  expect(list.getAllByText("Ficha")).toHaveLength(2);
  expect(base.weights[0].weight_kg).toBe("310.750");
});
it("limita o DOM a 50 animais e pesquisa o lote inteiro com 2.000 integrantes", () => {
  const animals = Array.from({ length: 2000 }, (_, i) => ({
    ...a,
    id: "id-" + (i + 1),
  }));
  const moves = animals.map(({ id }) => ({
    ...entry,
    id: "m" + id,
    animal_id: id,
  }));
  const tags = animals.map(({ id }, i) => ({
    ...base.tags[0],
    animal_id: id,
    value: "BR-" + (i + 1),
  }));
  show([], { ...base, animals, moves, tags, weights: [] });
  tab("Animais");
  const list = within(document.querySelector(".lot-members") as HTMLElement);
  const visible = () => document.querySelectorAll("button.herd-row").length;
  list.getByText("2.000 animais");
  expect(visible()).toBe(50);
  list.getByText("BR-50");
  fireEvent.click(list.getAllByRole("button", { name: "Próxima" })[0]);
  list.getByText("BR-51");
  expect(visible()).toBe(50);
  fireEvent.change(list.getByRole("searchbox"), {
    target: { value: "BR-2000" },
  });
  expect(visible()).toBe(1);
  list.getByText("BR-2000");
  list.getByText("Sem peso");
  fireEvent.click(list.getByText("Limpar busca e filtros"));
  list.getByText("BR-1");
});
it("agrupa e filtra pelo dia da propriedade mesmo após meia-noite UTC, mantendo os instantes e antigos integrantes", () => {
  const at = "2023-08-11T02:59:00Z";
  const moves = [
    entry,
    {
      ...entry,
      id: "m2",
      from_lot_id: "L1",
      to_lot_id: "L2",
      at,
      reason: "Troca de lote",
    },
    { ...entry, id: "m3", animal_id: "b", at: "2023-08-11T03:00:00Z" },
  ];
  show([], { ...base, moves }, "America/Sao_Paulo");
  tab("Movimentações");
  const history = within(
    screen.getByRole("region", { name: "Histórico de movimentações" }),
  );
  expect(history.getAllByRole("heading")).toHaveLength(2);
  expect(history.getByText("23:59").getAttribute("datetime")).toBe(at);
  history.getByText("00:00");
  fireEvent.click(history.getByText("Filtros"));
  const fill = (el: HTMLElement, value: string) =>
    fireEvent.change(el, { target: { value } });
  fill(history.getByLabelText("De"), "2023-08-10");
  fill(history.getByLabelText("Até"), "2023-08-10");
  expect(history.getAllByRole("heading")).toHaveLength(1);
  fill(history.getByLabelText("Tipo de movimentação"), "Saída");
  fill(history.getByRole("searchbox"), "br-18");
  history.getByText("L1 · Lote A");
  history.getByText("L2 · Lote B");
  history.getByText("Troca de lote");
  expect(document.querySelectorAll(".lot-move")).toHaveLength(1);
  fill(history.getByLabelText("Até"), "2023-08-09");
  history.getByRole("alert");
  fireEvent.click(history.getByText("Limpar filtros"));
  expect(document.querySelectorAll(".lot-move")).toHaveLength(3);
  expect(moves[1].at).toBe(at);
});
it("mantém UTC sinalizado para cópias sem fuso ou com zoneamento não reconhecido", () => {
  for (const zone of [undefined, "Fuso/Inválido"]) {
    const clock = movementClock(zone);
    expect(clock.label).toContain("UTC");
    expect(clock.time(entry.at)).toBe("12:00");
  }
});
