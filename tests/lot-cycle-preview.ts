// Testa o HTML empacotado em memória, com o navegador offline e entradas de toque.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chooseTheme, checkTheme, checkScreen } from "./appearance";

const folder = ".npm-cache/d091";
const html = readFileSync(".npm-cache/c091/previa/index.html", "utf8");
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  for (const theme of ["claro", "escuro"] as const) {
    const ctx = await browser.newContext({
      offline: true,
      hasTouch: true,
      locale: "pt-BR",
      viewport: { width: 834, height: 1112 },
      reducedMotion: "reduce",
    });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const origin = "http://amostra.invalid/";
    await ctx.route("**/*", (r) => {
      if (r.request().url() === origin)
        return r.fulfill({
          contentType: "text/html; charset=utf-8",
          body: html,
        });
      errors.push(r.request().url().slice(0, 60));
      return r.abort();
    });
    page.setDefaultTimeout(6500);
    await page.goto(origin);
    const touch = (name: string) =>
      page.getByRole("button", { name, exact: true }).tap();
    const rows = page.locator("button.lot-row:visible");
    const open = (name: string) => rows.filter({ hasText: name }).tap();
    async function shot(name: string, phone = false) {
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (const width of [
        320, 360, 390, 540, 700, 768, 834, 1024, 1280, 1440,
      ]) {
        await page.setViewportSize({ width, height: 900 });
        const issues = await page.evaluate(() => {
          const items = [];
          if (document.documentElement.scrollWidth > innerWidth)
            items.push("página");
          for (const el of document.querySelectorAll<HTMLElement>(
            ".lot-board,.lot-board *, .field-hero, .field-nav",
          )) {
            if (!el.clientWidth || el.matches("input,textarea,select,svg *"))
              continue;
            const { left, right } = el.getBoundingClientRect();
            if (
              left < -1 ||
              right > innerWidth + 1 ||
              el.scrollWidth > el.clientWidth + 1
            )
              items.push(
                [el.tagName, el.className, el.scrollWidth, el.clientWidth].join(
                  " ",
                ),
              );
          }
          return items;
        });
        assert.deepEqual(
          issues,
          [],
          name + " " + width + " " + issues.join(", "),
        );
      }
      for (const [width, height] of phone
        ? [
            [390, 844],
            [834, 1112],
          ]
        : [[834, 1112]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => window.scrollTo(0, 0));
        const file = name + (width === 390 ? "-celular" : "") + "-" + theme;
        await checkScreen(page, file);
        await page.screenshot({
          path: folder + "/" + file + ".png",
          fullPage: true,
          animations: "disabled",
        });
      }
    }
    await chooseTheme(page, theme === "claro" ? "Tema claro" : "Tema escuro");
    await checkTheme(page, theme === "claro" ? "light" : "dark");
    assert.equal(
      await page.locator(".dashboard .herd-total strong").innerText(),
      "6",
    );
    await shot("painel");
    await touch("Abrir menu");
    await touch("Rebanho");
    await touch("Lotes");
    assert.equal(await rows.count(), 4);
    await shot("lotes", true);
    await touch("Filtros");
    const option = async (label: string, text: string) =>
      page.getByLabel(label, { exact: true }).selectOption({ label: text });
    await option("Situação do lote", "Encerrados");
    assert.match(await rows.innerText(), /Baixada/);
    await option("Situação do lote", "Ativos");
    assert.equal(await rows.count(), 3);
    await option("Finalidade produtiva", "Terminação");
    await option("Categoria do lote", "Bois");
    await option("Fase do lote", "Engorda");
    await page.getByRole("searchbox", { name: "Buscar lote" }).fill("d03");
    assert.match(await rows.innerText(), /Porteira/);
    await shot("filtros");
    await touch("Limpar filtros");
    await open("Cedro");
    await shot("visao-geral");
    await touch("Encerrar lote");
    await page.getByText(/Há 4 animais vinculados/).waitFor();
    assert.equal(await page.locator(".lot-change").count(), 0);
    await shot("impedimento");
    await touch("Voltar à visão geral");
    await touch("Todos os lotes");
    await open("Porteira");
    await touch("Editar lote");
    const form = page.locator(".lot-change");
    const name = form.locator("input[name=name]");
    await name.fill("  cedro  ");
    await touch("Salvar alterações");
    await form.getByText(/Nome em uso/).waitFor();
    await name.fill("Porteira Norte");
    await form.locator("input[name=purpose]").fill("Terminação a pasto");
    await form
      .locator("textarea[name=notes]")
      .fill("Cadastro revisado pela equipe.");
    await form
      .locator("input[name=description]")
      .fill("Grupo acompanhado na área norte");
    await name.focus();
    await name.blur();
    await form.locator("input[name=purpose]").dispatchEvent("input");
    await touch("Salvar alterações");
    await page.getByText("Edição pendente").waitFor();
    await shot("pendente");
    await touch("Simular confirmação");
    await page
      .locator(".lot-hero")
      .getByText(/Porteira Norte/)
      .waitFor();
    await touch("Editar lote");
    await shot("edicao", true);
    await touch("Cancelar");
    await page.locator(".lot-card summary").tap();
    await shot("cadastro");
    await page.locator(".lot-card summary").tap();
    for (const [action, title, reason] of [
      [
        "encerramento",
        "Encerrar lote",
        "Ciclo concluído após a saída do último animal.",
      ],
      ["reativação", "Reativar lote", "Novo ciclo de terminação a pasto."],
    ]) {
      await touch(title);
      await touch("Confirmar " + action);
      assert.equal(await page.locator(".lot-pending").count(), 0);
      await form.locator("textarea").fill(reason);
      assert.equal(
        await form.evaluate((el) => (el as HTMLFormElement).checkValidity()),
        false,
      );
      await form.getByRole("checkbox").check();
      await shot(
        action === "encerramento" ? "encerramento" : "reativacao",
        true,
      );
      await touch("Confirmar " + action);
      await page.locator(".lot-pending").waitFor();
      const status = page.locator(".lot-meta .pill");
      assert.equal(
        await status.innerText(),
        action === "encerramento" ? "Ativo" : "Encerrado",
      );
      await touch("Simular confirmação");
      assert.equal(
        await status.innerText(),
        action === "encerramento" ? "Encerrado" : "Ativo",
      );
      if (action === "encerramento") {
        await shot("encerrado");
        assert.equal(await page.locator(".lot-totals").count(), 0);
        await touch("Histórico");
        await page
          .locator(".lot-stay")
          .getByText(/0,800 kg\/dia/)
          .waitFor();
        await page.locator(".lot-stay summary").tap();
        await shot("desempenho");
        await page.locator(".lot-tabs").getByText("Visão geral").tap();
      }
    }
    await page.getByText(/Nenhum animal confirmado/).waitFor();
    await touch("Histórico");
    const history = page.locator(".lot-archive");
    assert.equal(await history.locator(".lot-event").count(), 4);
    assert.equal(await history.locator(".lot-stay").count(), 1);
    await history.getByText(/Ciclo concluído/).waitFor();
    await history.getByText(/Novo ciclo/).waitFor();
    await history.locator(".lot-stay summary").tap();
    await shot("historico", true);
    await chooseTheme(page, "Automático");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await checkTheme(page, colorScheme);
    }
    assert.deepEqual(await page.evaluate(() => indexedDB.databases()), []);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log(
    "09.1-D · dashboard, filtros, histórico por passagem, estados pendentes, bloqueios, edição, encerramento, reativação, contraste, 10 larguras e temas sem rede passaram.",
  );
} finally {
  await browser.close();
}
