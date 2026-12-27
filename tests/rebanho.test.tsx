// @vitest-environment jsdom
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";
import { it, afterEach, expect, vi } from "vitest";
import { demoBase } from "@/features/dashboard/demoHerd";
import { Dashboard } from "@/features/dashboard/Dashboard";
import { herd, panelTotals } from "@/features/field/herd";
import { HerdList } from "@/features/field/HerdList";
import { WeightLog } from "@/features/field/WeightLog";
import { newestWeights } from "@/features/field/fieldFormat";
import type { Scope, Snapshot } from "@/domain/field";

afterEach(cleanup);
const scope: Scope = {
  actor_id: "employee",
  property_id: "farm",
  access_revision: "1.1.1",
  device_id: "test",
  owner: false,
  valid_until: 0,
  permissions: [
    "animals.read",
    "animals.offline",
    "identifications.read",
    "identifications.offline",
    "weights.read",
    "weights.offline",
    "weights.create",
    "lots.read",
    "lots.offline",
    "movements.read",
    "movements.offline",
  ],
};
const large: Snapshot = {
  ...demoBase,
  animals: Array.from({ length: 2000 }, (_, i) => ({
    ...demoBase.animals[0],
    id: "id-" + (i + 1),
  })),
  tags: Array.from({ length: 2000 }, (_, i) => ({
    ...demoBase.tags[0],
    animal_id: "id-" + (i + 1),
    value: "BR-" + (i + 1),
  })),
  records: [],
  moves: [],
  weights: [],
};
it("o painel operacional usa somente a base confirmada de ativos e respeita a falta de acesso aos lotes", () => {
  const copy: Snapshot = {
    ...demoBase,
    animals: demoBase.animals.map((a, i) =>
      i === 0 ? { ...a, status: "closed" } : a,
    ),
  };
  const { container, rerender } = render(
    <Dashboard confirmed={panelTotals(copy, false)} />,
  );
  expect(container.querySelector(".herd-total strong")?.textContent).toBe("5");
  expect(container.querySelector(".chart-total strong")?.textContent).toBe("5");
  expect(
    container.querySelectorAll(".simulation, .task-list, .demo-badge"),
  ).toHaveLength(0);
  screen.getByText("Sem acesso");
  screen.getByText("Sem informação");
  rerender(
    <Dashboard confirmed={panelTotals({ ...copy, animals: [] }, true)} />,
  );
  expect(container.querySelector(".herd-total strong")?.textContent).toBe("0");
  expect(container.querySelector(".metric strong")?.textContent).toBe("3");
});
it("a listagem geral pagina no máximo 50 linhas e pesquisa todas as fichas", () => {
  const select = vi.fn();
  render(
    <HerdList
      animals={herd(large)}
      weights={large.weights}
      data={{ base: large, permit: "", lastSeen: 0, outbox: [], conflicts: [] }}
      scope={scope}
      select={select}
    />,
  );
  expect(document.querySelectorAll("button.herd-row")).toHaveLength(50);
  fireEvent.click(screen.getAllByText("Próxima")[0]);
  screen.getByText("BR-51");
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "BR-2000" },
  });
  fireEvent.click(screen.getByText("Ficha"));
  expect(select).toHaveBeenCalledWith("id-2000");
});
it("a pesagem exige seleção explícita, filtra entre 2.000 fichas e descarta o UUID anterior ao trocar a busca", () => {
  const save = vi.fn();
  render(
    <WeightLog
      scope={scope}
      view={large}
      animals={herd(large)}
      pending={new Set()}
      busy={false}
      save={save}
    />,
  );
  const picker = screen.getByRole("combobox", { name: "Animal" });
  fireEvent.focus(picker);
  expect(screen.getAllByRole("option")).toHaveLength(20);
  const search = (value: string) =>
    fireEvent.change(picker, { target: { value } });
  search("BR-2000");
  fireEvent.keyDown(picker, { key: "Enter" });
  fireEvent.change(screen.getByLabelText("Peso em kg"), {
    target: { value: "315,125" },
  });
  const submit = screen.getByRole("button", { name: "Registrar no aparelho" });
  search("br-1000");
  fireEvent.click(submit);
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("option"));
  fireEvent.click(submit);
  expect(save).toHaveBeenCalledWith([
    { kind: "weights", animal_id: "id-1000", weight_kg: "315,125" },
  ]);
});
it("restringe a busca ao código permitido e exclui fichas encerradas", () => {
  const mask = {
    ...scope,
    permissions: scope.permissions.filter(
      (key) => !key.startsWith("identifications."),
    ),
  };
  const animals = herd(demoBase);
  animals[0].status = "closed";
  render(
    <WeightLog
      scope={mask}
      view={demoBase}
      animals={animals}
      pending={new Set()}
      busy={false}
      save={vi.fn()}
    />,
  );
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  expect(screen.getAllByRole("option")).toHaveLength(5);
  expect(document.body.textContent).not.toMatch(/D-10[1-6]/);
  fireEvent.change(input, { target: { value: "D-103" } });
  screen.getByText("Nenhum animal ativo encontrado.");
  fireEvent.change(input, { target: { value: animals[2].id } });
  within(screen.getByRole("option")).getByText(animals[2].id.slice(-8));
});
it("ordena os instantes por data real sem modificar os registros de origem", () => {
  const records = [
    "2026-06-01T12:00:00Z",
    "2026-06-01T10:30:00-03:00",
    "2026-06-01T12:30:00Z",
  ].map((occurred_at, i) => ({ ...demoBase.weights[i], occurred_at }));
  expect(newestWeights(records)).toEqual([records[1], records[2], records[0]]);
  expect(records[0].occurred_at).toBe("2026-06-01T12:00:00Z");
});
