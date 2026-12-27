import Field from "./features/field/Field";
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { Agenda } from "./features/dashboard/Agenda";
import { App } from "./App";
afterEach(cleanup);
it("identifica a demonstração e troca a unidade do gráfico", () => {
  render(<App Field={Field} />);
  screen.getByText("Dados de demonstração");
  const chart = within(
    screen.getByRole("region", { name: "Rebanho por fase" }),
  );
  expect(chart.getByText("3").closest("strong")).toBeTruthy();
  expect(chart.getByText("50%").closest("strong")).toBeNull();
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "Percentual" },
  });
  for (const value of ["50%", "16,6%"])
    expect(chart.getByText(value).closest("strong")).toBeTruthy();
  expect(chart.getAllByText("16,7%")).toHaveLength(2);
  chart.getByText("3 cab.");
});
it("filtra tarefas e reinicia a demonstração ao remontar", () => {
  const { unmount } = render(<App Field={Field} />);
  fireEvent.click(screen.getAllByRole("checkbox")[0]);
  expect(document.querySelector(".metric.tasks strong")?.textContent).toBe("3");
  fireEvent.click(screen.getByText("Só pendentes"));
  expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  expect(
    screen.queryByRole("checkbox", { name: /Pesagem do lote D01/ }),
  ).toBeNull();
  unmount();
  render(<App Field={Field} />);
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(4);
});

it("mantém o horário, a tarefa e a categoria acessíveis na agenda", () => {
  render(<App Field={Field} />);
  const task = screen.getByRole("checkbox", {
    name: /^10:30\s*Rotação de pastagem\s*Pastagens$/,
  });
  fireEvent.click(task);
  const pending = screen.getByRole("button", {
    name: "Só pendentes",
    pressed: false,
  });
  fireEvent.click(pending);
  expect(
    screen.queryByRole("checkbox", { name: /Rotação de pastagem/ }),
  ).toBeNull();
  within(screen.getByRole("region", { name: "Atividades recentes" })).getByText(
    "Rotação de pastagem",
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Ver todas", pressed: true }),
  );
  screen.getByRole("checkbox", { name: /Rotação de pastagem/, checked: true });
});

it("separa a demonstração da entrada no caderno de campo", () => {
  render(<App Field={Field} />);
  fireEvent.click(screen.getByRole("button", { name: "Rebanho" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  screen.getByText("Acesso individual");
  expect(screen.queryByText("Dados de demonstração")).toBeNull();
  fireEvent.click(screen.getByRole("link", { name: "Visão geral" }));
});

it("mantém a identidade e o acesso a todos os módulos ao recolher o menu", () => {
  render(<App Field={Field} />);
  screen.getByRole("heading", { name: "Agropecuária Vale das Araras" });
  const toggle = screen.getByRole("button", { name: "Recolher menu" });
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  screen.getByRole("link", { name: "Visão geral", current: "page" });
  expect(
    screen.getByRole("link", { name: "Caderno de campo" }).getAttribute("href"),
  ).toBe("/campo");
  for (const name of [
    "Reprodução",
    "Sanidade",
    "Manejo",
    "Pastagens",
    "Estoque",
    "Financeiro",
    "Relatórios",
    "Mapas",
    "Administração",
    "Notificações",
  ]) {
    fireEvent.click(screen.getByRole("button", { name }));
    screen.getByRole("dialog", { name });
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
  }
  fireEvent.click(screen.getByRole("button", { name: "Expandir menu" }));
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
});

it("identifica a página atual e mantém a navegação pelo menu móvel", () => {
  render(<App Field={Field} />);
  const trigger = screen.getByRole("button", { name: "Abrir menu" });
  fireEvent.click(trigger);
  const menu = within(screen.getByRole("dialog", { name: "Menu" }));
  menu.getByRole("link", { name: "Agropecuária Vale das Araras" });
  expect(
    menu.getByRole("link", { name: "Caderno de campo" }).getAttribute("href"),
  ).toBe("/campo");
  menu.getByRole("link", { name: "Visão geral", current: "page" });
  fireEvent.click(menu.getByRole("button", { name: "Fechar menu" }));
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(trigger);
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Menu" })).getByRole("button", {
      name: "Pastagens",
    }),
  );
  expect(screen.queryByRole("dialog", { name: "Menu" })).toBeNull();
  screen.getByRole("dialog", { name: "Pastagens" });
});

it("mostra somente as conclusões da sessão na ordem mais recente", () => {
  const { unmount } = render(<App Field={Field} />);
  const message = "As tarefas concluídas na agenda aparecerão aqui.";
  screen.getByText(message);
  const [first, second] = screen.getAllByRole("checkbox");
  fireEvent.click(second);
  fireEvent.click(first);
  const history = within(
    screen.getByRole("region", { name: "Atividades recentes" }),
  );
  const items = history.getAllByRole("listitem");
  expect(items).toHaveLength(2);
  within(items[0]).getByText("Pesagem do lote D01");
  within(items[1]).getByText("Rotação de pastagem");
  fireEvent.click(first);
  expect(screen.getAllByText(/^Conclusão de tarefa/)).toHaveLength(1);
  unmount();
  render(<App Field={Field} />);
  screen.getByText(message);
});

it("permite retomar a agenda depois de concluir todas as tarefas", () => {
  render(<App Field={Field} />);
  fireEvent.click(screen.getByText("Só pendentes"));
  for (const checkbox of screen.getAllByRole("checkbox"))
    fireEvent.click(checkbox);
  screen.getByText("Nenhuma tarefa pendente.");
  screen.getByText("0");
  fireEvent.click(screen.getByText("Ver todas"));
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(4);
});

it("destaca atraso só após o minuto agendado e prioriza a conclusão", () => {
  const props = { onToggle: vi.fn(), done: [] as string[] };
  const { rerender } = render(
    <Agenda {...props} now={new Date(2026, 0, 1, 8, 0)} />,
  );
  const first = (description: string) =>
    screen.getByRole("checkbox", { name: /Pesagem do lote/, description });
  first("Pendente");
  rerender(<Agenda {...props} now={new Date(2026, 0, 1, 8, 1)} />);
  first("Atrasada");
  rerender(
    <Agenda {...props} done={["weigh"]} now={new Date(2026, 0, 1, 8, 1)} />,
  );
  first("Concluída");
});

it("mantém a escolha na sessão e informa se o navegador não puder salvá-la", () => {
  render(<App Field={Field} />);
  fireEvent.click(screen.getByLabelText("Configurações de aparência"));
  const storage = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new Error("indisponível");
    });
  try {
    fireEvent.click(screen.getByRole("radio", { name: "Tema escuro" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    screen.getByText(/Armazenamento indisponível/);
  } finally {
    storage.mockRestore();
    fireEvent.click(screen.getByRole("radio", { name: "Tema claro" }));
  }
});
