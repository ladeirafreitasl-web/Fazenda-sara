// O documento completo roda sem serviço, armazenamento de negócio ou rede.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chooseTheme, checkTheme, checkScreen } from "./appearance";
const folder = ".npm-cache/e091";
const html = readFileSync(folder + "/previa/index.html", "utf8");
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
mkdirSync(folder + "/shots", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  for (const theme of ["claro", "escuro"] as const) {
    const ctx = await browser.newContext({
      offline: true,
      locale: "pt-BR",
      hasTouch: true,
      viewport: { width: 834, height: 1112 },
      reducedMotion: "reduce",
    });
    const p = await ctx.newPage();
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await ctx.route("**/*", (r) => {
      if (r.request().url() === "http://previa.invalid/")
        return r.fulfill({
          body: html,
          contentType: "text/html; charset=utf-8",
        });
      errors.push(r.request().url().slice(0, 80));
      return r.abort();
    });
    p.setDefaultTimeout(5500);
    const work = p.locator(".group-work:visible");
    const journal = p.locator(".group-journal:visible");
    const button = (name: string) =>
      p.getByRole("button", { name, exact: true });
    const tap = (name: string) => button(name).tap();
    const origin = (name: string) =>
      work.locator(".group-source select").selectOption({ label: name });
    const search = work.getByRole("searchbox");
    const choose = (label: string, value: string) =>
      work
        .getByRole("combobox", { name: label, exact: true })
        .selectOption({ label: value });
    const rows = work.locator(".group-row");
    const checks = work.locator(".group-row input:checked");
    const route = async () => {
      await tap("Abrir menu");
      await tap("Rebanho");
      await tap("Lotes");
    };
    const open = (name: string) =>
      p.locator(".lot-row:visible").filter({ hasText: name }).tap();
    const start = () => tap("Movimentação coletiva");
    const review = async (dest: string) => {
      await choose("Destino", dest);
      await work.getByLabel("Motivo").fill("Separação para manejo");
      await work.getByLabel(/Observações/).fill("Conferido no curral.");
      await tap("Conferir movimentação");
    };
    const confirm = async () => {
      assert(await button("Confirmar movimentação").isDisabled());
      await work.getByRole("checkbox").check();
      await tap("Confirmar movimentação");
      await journal.getByText("Pendente", { exact: true }).waitFor();
    };
    async function shot(name: string, phone = false) {
      await p.evaluate(() => document.fonts.ready.then(() => true));
      for (const width of [
        320, 360, 390, 540, 700, 768, 834, 1024, 1280, 1440,
      ]) {
        await p.setViewportSize({ width, height: 920 });
        const issues = await p.evaluate(() => {
          const errors = [];
          if (document.documentElement.scrollWidth > innerWidth)
            errors.push("página");
          for (const el of document.querySelectorAll<HTMLElement>(
            ".group-work,.group-work *,.group-journal,.group-journal *, .field-hero",
          )) {
            if (!el.clientWidth || el.matches("input,textarea,select,svg *"))
              continue;
            const rect = el.getBoundingClientRect();
            if (
              rect.left < -1 ||
              rect.right > innerWidth + 1 ||
              el.scrollWidth > el.clientWidth + 2
            )
              errors.push(
                [el.tagName, el.className, el.clientWidth, el.scrollWidth].join(
                  " ",
                ),
              );
          }
          return errors;
        });
        assert.deepEqual(
          issues,
          [],
          name + " " + width + " " + issues.join("; "),
        );
      }
      for (const width of phone ? [390, 834] : [834]) {
        await p.setViewportSize({ width, height: width === 834 ? 1112 : 844 });
        const file = name + (width === 390 ? "-celular" : "") + "-" + theme;
        await p.evaluate(() => window.scrollTo(0, 0));
        await checkScreen(p, file);
        await p.screenshot({
          path: folder + "/shots/" + file + ".png",
          fullPage: true,
          animations: "disabled",
        });
      }
    }
    await p.goto("http://previa.invalid/");
    await chooseTheme(p, theme === "claro" ? "Tema claro" : "Tema escuro");
    await checkTheme(p, theme === "claro" ? "light" : "dark");
    assert.equal(
      await p.locator(".dashboard .herd-total strong").innerText(),
      "6",
    );
    await shot("painel");
    await route();
    await open("Cedro");
    await shot("lote");
    await start();
    await tap("Selecionar lote inteiro (4)");
    assert.equal(await checks.count(), 4);
    await search.fill("000101");
    assert.equal(await rows.count(), 1);
    await tap("Só os resultados (1)");
    assert.equal(await checks.count(), 1);
    await search.fill("ANT-101");
    assert.equal(await checks.count(), 1);
    await search.fill("");
    await rows.filter({ hasText: "D-104" }).tap();
    assert.equal(await checks.count(), 2);
    await shot("selecao", true);
    await tap("Filtros");
    await choose("Sexo", "Fêmea");
    await work.getByLabel("Peso mínimo (kg)").fill("300");
    assert.equal(await rows.count(), 2);
    await shot("filtros", true);
    await tap("Só os resultados (2)");
    await tap("Continuar");
    await tap("Conferir movimentação");
    await work.getByRole("alert").waitFor();
    assert.equal(
      await work
        .locator("option")
        .filter({ hasText: /Cedro|Baixada/ })
        .count(),
      0,
    );
    await choose("Destino", "D03 · Porteira");
    await work.getByLabel("Motivo").fill("Separação para manejo");
    await work.getByLabel(/Observações/).fill("Conferido no curral.");
    await shot("destino");
    await tap("Conferir movimentação");
    await work.getByText(/4 − 2 = 2/).waitFor();
    await work.getByText(/0 \+ 2 = 2/).waitFor();
    await work.getByText(/398,875 kg/).waitFor();
    await tap("Revisar seleção");
    assert.equal(await checks.count(), 2);
    await tap("Continuar");
    await tap("Conferir movimentação");
    await shot("conferencia", true);
    await confirm();
    await shot("pendente");
    await tap("Simular confirmação");
    await journal.getByText("Confirmada", { exact: true }).waitFor();
    await journal.locator("summary").tap();
    await shot("historico", true);
    await journal.locator(".group-person button").first().tap();
    await p.locator(".profile .group-journal").waitFor();
    await shot("ficha");
    await p.reload();
    await route();
    await open("Cedro");
    await start();
    await origin("D02 · Ipê · 2 animais");
    await tap("Selecionar todos (6)");
    assert.equal(await checks.count(), 6);
    await tap("Desmarcar todos");
    assert.equal(await checks.count(), 0);
    await tap("Selecionar todos (6)");
    await tap("Continuar");
    await review("D03 · Porteira");
    await work.getByText(/5 de 6/).waitFor();
    await shot("unificacao");
    await confirm();
    await tap("Simular confirmação");
    await tap("Lotes");
    await tap("Todos os lotes");
    await open("Porteira");
    await p.locator(".lot-totals").getByText("6", { exact: true }).waitFor();
    await p.locator(".lot-tabs").getByText("Histórico").tap();
    await journal.getByText(/6 animais/).waitFor();
    await p.reload();
    await route();
    await tap("Movimentações");
    await start();
    await origin("D02 · Ipê · 2 animais");
    await tap("Selecionar lote inteiro (2)");
    await tap("Continuar");
    await work.locator(".lot-create summary").tap();
    await work.locator("input[name=code]").fill("T05");
    await work.locator("input[name=name]").fill("Capim");
    await tap("Criar lote");
    await review("T05 · Capim · cadastro pendente");
    await confirm();
    await tap("Simular confirmação");
    await journal.getByText(/Capim/).waitFor();
    await p.reload();
    await route();
    await p.getByRole("button", { name: /Central de sincronização/ }).tap();
    await tap("Restaurar cenários");
    await tap("Fechar central");
    await open("Cedro");
    await start();
    await tap("Selecionar lote inteiro (4)");
    await tap("Continuar");
    await review("D03 · Porteira");
    await work.getByText(/Revise os impedimentos/).waitFor();
    assert(await button("Confirmar movimentação").isDisabled());
    await shot("impedimentos");
    await chooseTheme(p, "Automático");
    for (const colorScheme of ["light", "dark"] as const) {
      await p.emulateMedia({ colorScheme });
      await checkTheme(p, colorScheme);
    }
    assert.deepEqual(await p.evaluate(() => indexedDB.databases()), []);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log(
    "09.1-E · toque, dashboard, seleção filtrada, RFID, divisão, unificação, novo destino, impedimentos, conferência, histórico, temas, 10 larguras e rede desligada passaram.",
  );
} finally {
  await browser.close();
}
