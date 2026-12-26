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
import { phases } from "./demo";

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
  expect(screen.getAllByText("552")).toHaveLength(2);
  for (const text of ["39,1%", "43,5%", "17,4%"]) screen.getByText(text);
  const slice = container.querySelector('circle[data-phase="Recria"]')!;
  const bar = container.querySelector<HTMLElement>(
    'li[data-phase="Recria"] .phase-track span',
  )!;
  expect(parseFloat(slice.getAttribute("stroke-dasharray")!)).toBeCloseTo(
    24000 / 552,
  );
  expect(Number(slice.getAttribute("stroke-dashoffset"))).toBeCloseTo(
    -21600 / 552,
  );
  expect(parseFloat(bar.style.width)).toBeCloseTo(24000 / 552);
  press("Diminuir Cria");
  press("Aumentar Engorda");
  screen.getByDisplayValue("215");
  screen.getByDisplayValue("97");
  press("Restaurar");
  expect(screen.getAllByText("480")).toHaveLength(2);
  for (const value of ["216", "168", "96"]) screen.getByDisplayValue(value);
  expect(bar.style.width).toBe("35%");
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(1);
  edit("Cria", "10");
  press("Encerrar");
  expect(screen.getAllByText("480")).toHaveLength(2);
  expect(write).not.toHaveBeenCalled();
});

it("mantém entradas não negativas e trata corretamente o rebanho vazio", () => {
  const { container, unmount } = render(<Dashboard />);
  press("Simular distribuição");
  for (const text of ["-4", "2.5", "1e6", "1000000"]) {
    edit("Cria", text);
    screen.getByDisplayValue("216");
  }
  for (const [name] of phases) edit(name, "0");
  expect(screen.getAllByText("0%")).toHaveLength(3);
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
  expect(screen.getAllByText("480")).toHaveLength(2);
  expect(screen.queryByDisplayValue("1")).toBeNull();
});
