// @vitest-environment jsdom
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";
import { it, afterEach, expect, vi } from "vitest";
import { type Snapshot, type Scope } from "@/domain/field";
import { identifier } from "@/domain/identification";
import type { Payload } from "@/data/local/vault";
import { herd } from "@/features/field/herd";
import {
  individualHistory,
  performanceFor,
  daily,
} from "@/features/field/profileData";
import { AnimalProfile } from "@/features/field/AnimalProfile";
import { AnimalForm } from "@/features/field/AnimalForm";
import { demoBase } from "@/features/dashboard/demoHerd";
afterEach(cleanup);
const id = demoBase.animals[0].id;
const scope: Scope = {
  actor_id: "test",
  device_id: "local",
  property_id: "p",
  owner: false,
  valid_until: 0,
  access_revision: "1.1.1",
  permissions: [
    "animals.read",
    "animals.offline",
    "weights.read",
    "weights.offline",
  ],
};
const state = (base: Snapshot): Payload => ({
  base,
  lastSeen: 0,
  permit: "",
  outbox: [],
  conflicts: [],
});
const sample = () => structuredClone(demoBase);
function show(view: Snapshot, initial: number) {
  const animals = herd(view);
  render(
    <AnimalProfile
      data={state(view)}
      demo={false}
      animal={animals[0]}
      animals={animals}
      view={view}
      scope={scope}
      save={vi.fn()}
      busy={false}
      select={vi.fn()}
      initial={initial}
    />,
  );
}
it("mantém zeros e permite códigos alfanuméricos sem máscara", () => {
  expect(identifier(" 000az-1_x ")).toBe("000AZ-1_X");
  for (const bad of ["", " * ", "x".repeat(49), "12 34"])
    expect(identifier(bad)).toBeNull();
});
it("usa as duas últimas datas UTC válidas, ignora empates contraditórios e preserva gramas e perdas", () => {
  const rows = ["301.552", "300.211", "300.210", "301.123", "301.124", "0"].map(
    (weight_kg, i) => ({
      animal_id: id,
      weight_kg,
      occurred_at:
        "2026-02-0" +
        [1, 3, 3, 4, 4, 5][i] +
        "T0" +
        [3, 2, 3, 1, 1, 1][i] +
        ":00:00Z",
      id: String(i),
    }),
  );
  const p = performanceFor(rows, id, Date.UTC(2026, 3, 1));
  expect(p.points).toHaveLength(2);
  expect(p.delta).toBe(-1.342);
  expect(p.gain).toBe(-0.671);
  expect(daily(p)).toBe("-0,671 kg/dia");
  expect(performanceFor(rows.slice(1, 3), id).gain).toBeNull();
  expect(performanceFor([], id).gain).toBeNull();
});
it("não inventa cadastro nem entrada sem evento, nem identifica um animal sem brinco", () => {
  const v = sample();
  v.animals[0].born_on = null;
  v.records = [];
  v.tags = [];
  v.moves = [];
  v.weights = [];
  expect(individualHistory(id, v, scope, state(v))).toHaveLength(0);
  show(v, 0);
  expect(screen.getByText(id)).toBeTruthy();
  expect(screen.getByText("Sem pesagem")).toBeTruthy();
  expect(screen.getByText("Não informada")).toBeTruthy();
  expect(screen.queryByText("D-101")).toBeNull();
});
it("limita uma linha do tempo de 5.000 pesagens sem expor identificações ou lotes restritos", () => {
  const v = sample();
  v.weights = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i),
    animal_id: id,
    weight_kg: "320.50",
    occurred_at: new Date(1700000000000 + i * 60000).toISOString(),
  }));
  const events = individualHistory(id, v, scope, state(v));
  expect(events).toHaveLength(5001);
  expect(
    events.some((e) => e.info.includes("D-101") || e.title === "Movimentação"),
  ).toBe(false);
  show(v, 5);
  const timeline = within(screen.getByRole("list"));
  expect(timeline.getAllByRole("listitem")).toHaveLength(40);
  fireEvent.click(screen.getByRole("button", { name: "Mostrar mais" }));
  expect(timeline.getAllByRole("listitem")).toHaveLength(80);
});
it("impede brinco anterior também no grupo e conserva os dados digitados", () => {
  const save = vi.fn();
  render(
    <AnimalForm
      save={save}
      animals={[]}
      busy={false}
      tags
      reserved={new Set(["ANT-1"])}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Coletivo" }));
  const input = screen.getByRole("textbox", { name: /Brincos do grupo/ });
  fireEvent.change(input, { target: { value: "Novo; ant-1" } });
  fireEvent.submit(input.closest("form")!);
  expect(screen.getByRole("alert").textContent).toContain("ANT-1");
  expect(save).not.toHaveBeenCalled();
  expect((input as HTMLTextAreaElement).value).toBe("Novo; ant-1");
});
