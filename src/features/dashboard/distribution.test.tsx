// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { HerdDistribution } from "@/components/HerdDistribution";
import { herdDistribution } from "@/lib/herdDistribution";
import { Dashboard } from "./Dashboard";
import { demoTotals } from "./demo";
const phases = [
  ["Cria", 216],
  ["Recria", 168],
  ["Engorda", 96],
] as const;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("mantém a geometria exata e reparte o arredondamento da legenda", () => {
  const baseline = herdDistribution(phases);
  expect(baseline.total).toBe(480);
  expect(baseline.segments.map((s) => [s.start, s.share, s.percent])).toEqual([
    [0, 45, "45%"],
    [45, 35, "35%"],
    [80, 20, "20%"],
  ]);
  const thirds = herdDistribution(phases.map(([name]) => [name, 1]));
  expect(thirds.segments.map((s) => s.percent)).toEqual([
    "33,4%",
    "33,3%",
    "33,3%",
  ]);
  expect(thirds.segments[0].share).toBeCloseTo(100 / 3, 10);
});

it("reage aos totais recebidos sem controles ou exemplos na distribuição operacional", () => {
  const { rerender, container } = render(
    <HerdDistribution data={herdDistribution([["Recria", 3]])} />,
  );
  screen.getByText("100%");
  rerender(
    <HerdDistribution
      data={herdDistribution([
        ["Recria", 3],
        ["Sem informação", 1],
      ])}
    />,
  );
  screen.getByText("Sem informação");
  screen.getByText("75%");
  screen.getByText("25%");
  expect(container.querySelector(".chart-total strong")?.textContent).toBe("4");
  const slice = () =>
    container.querySelector('circle[data-phase="Sem informação"]');
  const hatch = container.querySelector("pattern")!;
  expect(slice()?.getAttribute("stroke")).toBe(`url(#${hatch.id})`);
  expect(slice()?.getAttribute("stroke-dasharray")).toBe("25 100");
  expect(slice()?.getAttribute("stroke-dashoffset")).toBe("-75");
  expect(container.querySelector("button, input, select")).toBeNull();
  rerender(
    <HerdDistribution data={herdDistribution([["Sem informação", 4]])} />,
  );
  expect(slice()?.getAttribute("stroke-dasharray")).toBe("100 100");
  screen.getByText("100%");
  rerender(<HerdDistribution data={herdDistribution([["Recria", 4]])} />);
  expect(slice()).toBeNull();
  expect(container.querySelector("pattern")).toBeNull();
  expect(screen.queryByText("480")).toBeNull();
});

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const edit = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText("Animais em " + name), {
    target: { value },
  });

it("simula, atualiza os dois totais, as barras e os segmentos e restaura sem tocar na agenda", () => {
  const write = vi.spyOn(Storage.prototype, "setItem");
  const { container } = render(<Dashboard />);
  fireEvent.click(screen.getAllByRole("checkbox")[0]);
  press("Simular distribuição");
  edit("Recria", "240");
  expect(screen.getAllByText("245")).toHaveLength(2);
  for (const text of ["1,2%", "98%"]) screen.getByText(text);
  expect(screen.getAllByText("0,4%")).toHaveLength(2);
  const slice = container.querySelector('circle[data-phase="Recria"]')!;
  const bar = container.querySelector<HTMLElement>(
    'li[data-phase="Recria"] .phase-track span',
  )!;
  expect(parseFloat(slice.getAttribute("stroke-dasharray")!)).toBeCloseTo(
    24000 / 245,
  );
  expect(Number(slice.getAttribute("stroke-dashoffset"))).toBeCloseTo(
    -300 / 245,
  );
  expect(parseFloat(bar.style.width)).toBeCloseTo(24000 / 245);
  press("Diminuir Cria");
  press("Aumentar Engorda");
  expect(screen.getAllByDisplayValue("2")).toHaveLength(2);
  press("Restaurar");
  expect(screen.getAllByText("6")).toHaveLength(2);
  screen.getByDisplayValue("3");
  expect(screen.getAllByDisplayValue("1")).toHaveLength(3);
  expect(parseFloat(bar.style.width)).toBeCloseTo(100 / 6);
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(1);
  edit("Cria", "10");
  press("Encerrar");
  expect(screen.getAllByText("6")).toHaveLength(2);
  expect(write).not.toHaveBeenCalled();
});

it("mantém entradas não negativas e trata corretamente o rebanho vazio", () => {
  const { container, unmount } = render(<Dashboard />);
  press("Simular distribuição");
  for (const text of ["-4", "2.5", "1e6", "1000000"]) {
    edit("Cria", text);
    screen.getByDisplayValue("3");
  }
  for (const [name] of demoTotals.phases) edit(name, "0");
  expect(screen.getAllByText("0%")).toHaveLength(4);
  expect(container.querySelectorAll("circle[data-phase]")).toHaveLength(0);
  expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  expect(
    screen.getByRole<HTMLButtonElement>("button", { name: "Diminuir Cria" })
      .disabled,
  ).toBe(true);
  press("Aumentar Recria");
  const ring = within(container.querySelector<HTMLElement>(".chart-total")!);
  ring.getByText("1");
  ring.getByText("cabeça");
  screen.getByText("100%");
  unmount();
  render(<Dashboard />);
  expect(screen.getAllByText("6")).toHaveLength(2);
  expect(screen.queryByDisplayValue("1")).toBeNull();
});
