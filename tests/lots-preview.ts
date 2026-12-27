// Executar após o build e a geração de galeria/gerar.mjs --lotes.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright-core";
import { chooseTheme, checkTheme, checkScreen } from "./appearance";

const dir = ".npm-cache/lotes091";
const html = readFileSync(dir + "/previa/index.html", "utf8");
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  const context = await browser.newContext({
    hasTouch: true,
    offline: true,
    locale: "pt-BR",
    viewport: { width: 834, height: 1112 },
    reducedMotion: "reduce",
  });
  const p = await context.newPage();
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const url = "http://amostra.invalid/";
  await context.route("**/*", (route) => {
    if (route.request().url() === url)
      return route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: html,
      });
    errors.push(route.request().url().slice(0, 80));
    return route.abort();
  });
  p.setDefaultTimeout(6500);
  await p.goto(url);
  const tap = (name: string) =>
    p.getByRole("button", { name, exact: true }).tap();
  const open = (name: string) =>
    p.locator("button.lot-row").filter({ hasText: name }).tap();
  const shot = async (name: string) => {
    await p.evaluate(() => window.scrollTo(0, 0));
    await checkScreen(p, name);
    if (process.env.VDA_LOT_SHOTS === "1") {
      mkdirSync(dir + "/capturas", { recursive: true });
      await p.screenshot({
        path: dir + "/capturas/" + name + ".png",
        fullPage: true,
        animations: "disabled",
      });
    }
  };
  // Verifica a área interna, inclusive quando o elemento pai esconderia o excesso.
  async function checkWidths(section: string) {
    const original = p.viewportSize()!;
    for (const width of [320, 360, 390, 540, 700, 704, 768, 834, 1024, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      const issues = await p.evaluate(() => {
        const errors: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth)
          errors.push("página");
        for (const el of document.querySelectorAll<HTMLElement>(
          ".topline,.field-nav,.lot-board,.lot-board *",
        )) {
          if (!el.clientWidth || el.matches("input[type=search]")) continue;
          const { left, right } = el.getBoundingClientRect();
          if (
            left < -1 ||
            right > innerWidth + 1 ||
            el.scrollWidth > el.clientWidth + 1
          )
            errors.push(
              [el.tagName, el.className, el.scrollWidth, el.clientWidth].join(
                " ",
              ),
            );
        }
        return errors;
      });
      assert.deepEqual(
        issues,
        [],
        section + " " + width + " " + issues.join(", "),
      );
    }
    await p.setViewportSize(original);
  }
  const totals = p.locator(".lot-totals");
  for (const theme of ["claro", "escuro"] as const) {
    await chooseTheme(p, theme === "claro" ? "Tema claro" : "Tema escuro");
    await checkTheme(p, theme === "claro" ? "light" : "dark");
    await p.setViewportSize({ width: 834, height: 1112 });
    await context.setOffline(false);
    await p.getByRole("button", { name: "Fila em dia" }).waitFor();
    await shot("lotes-tablet-" + theme);
    await p.getByRole("searchbox", { name: "Buscar lote" }).fill("D0");
    await tap("Filtros");
    await p.getByLabel("Situação do lote").selectOption("Ativos");
    await p.getByLabel("Lotes com a fase").selectOption("Engorda");
    assert.equal(await p.locator("button.lot-row").count(), 1);
    await checkWidths("diretório com filtros");
    await open("Cedro");
    assert.match(await totals.innerText(), /516,688/);
    assert.match(await totals.innerText(), /2\.066,75/);
    assert.match(await totals.innerText(), /0,707/);
    assert.match(await totals.innerText(), /3 de 4 animais/);
    await shot("resumo-tablet-" + theme);
    await checkWidths("visão geral");
    for (const phase of ["Cria", "Recria", "Engorda"]) {
      const match = await p
        .locator('[data-group="' + phase + '"] .lot-line i')
        .evaluate((el, phase) => {
          const token = getComputedStyle(el)
            .getPropertyValue("--plot-" + phase.toLowerCase())
            .trim();
          const ctx = document.createElement("canvas").getContext("2d")!;
          ctx.fillStyle = getComputedStyle(el).backgroundColor;
          return ctx.fillStyle === token;
        }, phase);
      assert(match, "Cor do painel em " + phase);
    }
    await context.setOffline(true);
    await p.getByRole("button", { name: "Acesso local" }).waitFor();
    for (const [width, height] of [
      [320, 640],
      [390, 844],
      [704, 920],
      [768, 1024],
      [1024, 768],
      [1440, 960],
    ]) {
      await p.setViewportSize({ width, height });
      if (width === 390) await shot("resumo-celular-" + theme);
      else await checkScreen(p, "resumo-" + width + "-" + theme);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator(".lot-notes summary").tap();
    await p.locator(".lot-notes li").last().waitFor();
    await tap("Animais");
    const members = p.locator("button.herd-row");
    assert.equal(await members.count(), 4);
    assert.doesNotMatch((await members.allInnerTexts()).join(" "), /Cedro/);
    assert.match((await members.allInnerTexts()).join(" "), /310,25 kg/);
    await shot("animais-celular-" + theme);
    await p.setViewportSize({ width: 834, height: 1112 });
    await shot("animais-tablet-" + theme);
    await p.setViewportSize({ width: 390, height: 844 });
    await tap("Filtros");
    await p.getByRole("searchbox", { name: "Buscar animal" }).fill("d-10");
    await p.getByLabel("Fase produtiva", { exact: true }).selectOption("Cria");
    await p.getByLabel("Sexo", { exact: true }).selectOption("Fêmea");
    assert.equal(await p.locator("button.herd-row").count(), 1);
    await checkWidths("integrantes com filtros");
    await shot("filtros-" + theme);
    await p.locator("button.herd-row").tap();
    await p
      .getByRole("heading", { name: "Brinco D-101", exact: true })
      .waitFor();
    await tap("Voltar ao lote");
    assert.equal(await p.locator("button.herd-row").count(), 1);
    await tap("Limpar busca e filtros");
    assert.equal(await p.locator("button.herd-row").count(), 4);
    await tap("Movimentações");
    assert.equal(await p.locator(".lot-history .lot-move").count(), 4);
    const selected = p.locator('.lot-tabs button[aria-pressed="true"]');
    await selected.hover();
    assert.equal(
      await selected.evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgba(0, 0, 0, 0)",
    );
    await shot("movimentos-celular-" + theme);
    const rows = p.locator(".lot-move");
    assert.equal(await p.locator(".move-group").count(), 2);
    assert.match(await rows.first().innerText(), /D03 · Porteira/);
    assert.match(await rows.first().innerText(), /D01 · Cedro/);
    const day = await p
      .locator(".move-group h3 time")
      .first()
      .getAttribute("datetime");
    assert(day);
    await tap("Filtros");
    await p.getByLabel("De", { exact: true }).fill(day);
    await p.getByLabel("Até", { exact: true }).fill(day);
    await p.getByLabel("Tipo de movimentação").selectOption("Entrada");
    await p
      .getByRole("searchbox", { name: "Buscar animal nas movimentações" })
      .fill("D-106");
    assert.equal(await rows.count(), 1);
    await p.setViewportSize({ width: 834, height: 1112 });
    await checkWidths("movimentações com filtros");
    await shot("movimentos-tablet-" + theme);
    await p.getByLabel("Tipo de movimentação").selectOption("Saída");
    assert.equal(await rows.count(), 0);
    await tap("Limpar filtros");
    assert.equal(await rows.count(), 4);
    await p.setViewportSize({ width: 390, height: 844 });
    await rows.first().tap();
    await p
      .locator('.sections button[aria-pressed="true"]')
      .filter({ hasText: "Movimentações" })
      .waitFor();
    await tap("Voltar ao lote");
    await tap("Todos os lotes");
    assert.equal(await p.locator("button.lot-row").count(), 1);
    await tap("Limpar filtros");
    await tap("Filtros");
    await shot("lotes-celular-" + theme);
    await open("Ipê");
    assert.match(await totals.innerText(), /156/);
    assert.match(await totals.innerText(), /Exige 100%/);
    assert.equal(await totals.getByText("—", { exact: true }).count(), 2);
    await p.locator(".lot-coverage").getByText("50%").waitFor();
    await shot("parcial-" + theme);
    await tap("Todos os lotes");
    await open("Porteira");
    await p.getByText(/Nenhum animal confirmado/).waitFor();
    await tap("Movimentações");
    await p
      .locator(".lot-history")
      .getByText("Saída", { exact: true })
      .waitFor();
    await tap("Todos os lotes");
    await open("Baixada");
    await p.locator(".lot-meta").getByText("Encerrado").waitFor();
    await tap("Todos os lotes");
  }
  await chooseTheme(p, "Automático");
  for (const colorScheme of ["light", "dark"] as const) {
    await p.emulateMedia({ colorScheme });
    await checkTheme(p, colorScheme);
    await checkScreen(p, "automático-" + colorScheme);
  }
  await p.getByRole("link", { name: "Voltar ao painel" }).tap();
  await p.locator(".herd-total").waitFor();
  await tap("Abrir menu");
  await p.getByRole("link", { name: "Caderno de campo", exact: true }).tap();
  await tap("Consultar animais");
  await p.locator("button.herd-row").first().waitFor();
  await tap("Lotes");
  await open("Cedro");
  assert.deepEqual(await p.evaluate(() => indexedDB.databases()), []);
  assert.deepEqual(errors, []);
  console.log(
    "HTML isolado · navegação, filtros, ficha, temas, indicadores, movimentos, 10 larguras e zero rede OK.",
  );
} finally {
  await browser.close();
}
