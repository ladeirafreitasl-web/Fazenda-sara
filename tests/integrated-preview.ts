import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { chooseTheme, checkTheme, checkScreen } from "./appearance";

const dir = ".npm-cache/b091";
const html = readFileSync(dir + "/previa/index.html", "utf8");
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
mkdirSync(dir + "/shots", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  for (const dark of [false, true]) {
    const ctx = await browser.newContext({
      offline: true,
      hasTouch: true,
      locale: "pt-BR",
      viewport: { width: 834, height: 1112 },
      reducedMotion: "reduce",
    });
    const p = await ctx.newPage();
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const url = "http://amostra.invalid/";
    await ctx.route("**/*", (r) => {
      if (r.request().url() === url)
        return r.fulfill({
          contentType: "text/html; charset=UTF-8",
          body: html,
        });
      errors.push(r.request().url().slice(0, 60));
      return r.abort();
    });
    p.setDefaultTimeout(5000);
    if (dark) await p.setContent(html);
    else await p.goto(url);
    const tap = (name: string) =>
      p.getByRole("button", { name, exact: true }).tap();
    async function visit(name: string) {
      if (p.viewportSize()!.width < 1024) await tap("Abrir menu");
      await p
        .getByRole(name === "Rebanho" ? "button" : "link", {
          name,
          exact: true,
        })
        .tap();
    }
    const theme = dark ? "escuro" : "claro";
    async function inspect(area: string, shot = true) {
      const size = p.viewportSize()!;
      for (const width of [
        320, 360, 390, 540, 700, 768, 834, 1024, 1280, 1440,
      ]) {
        await p.setViewportSize({ width, height: 900 });
        const over = await p.evaluate(() =>
          [
            ...document.querySelectorAll<HTMLElement>(
              ".header-inner,.field-ui,.quick-field,.field-nav,.lot-board,.lot-board *, .field-hero,.ledger,.ledger button,.sync-center,.sync-center section",
            ),
          ]
            .filter(
              (el) =>
                el.clientWidth &&
                !el.matches("input") &&
                el.scrollWidth > el.clientWidth + 1,
            )
            .map((el) => [el.className, el.scrollWidth, el.clientWidth]),
        );
        assert.deepEqual(
          over,
          [],
          area + " em " + width + " " + JSON.stringify(over),
        );
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          area + " em " + width,
        );
      }
      await p.setViewportSize(size);
      await p.evaluate(() => window.scrollTo(0, 0));
      await checkScreen(p, area + "-" + theme);
      if (shot)
        await p.screenshot({
          fullPage: true,
          path: dir + "/shots/" + area + "-" + theme + ".png",
          animations: "disabled",
        });
    }
    await chooseTheme(p, dark ? "Tema escuro" : "Tema claro");
    await checkTheme(p, dark ? "dark" : "light");
    await p.locator(".herd-total").waitFor();
    await p.setViewportSize({ width: 1280, height: 870 });
    await inspect("painel");
    await p.setViewportSize({ width: 834, height: 1112 });
    await p.getByRole("button", { name: /Central de sincronização/ }).tap();
    const center = p.getByRole("dialog", { name: "Central de sincronização" });
    await center.locator(".issue-toggle").first().tap();
    await center.getByText("306,125 kg").waitFor();
    await inspect("central");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({
      path: dir + "/shots/central-celular-" + theme + ".png",
      animations: "disabled",
    });
    await p.setViewportSize({ width: 834, height: 1112 });
    await tap("Simular sem rede");
    assert(
      await center
        .getByRole("button", { name: "Simular decisão" })
        .isDisabled(),
    );
    await tap("Simular reconexão");
    await p
      .getByLabel("Motivo da decisão")
      .fill("Conferido na ficha da pesagem");
    await tap("Simular decisão");
    await center.getByText("Decisões registradas (1)").click();
    await center.getByText("Conferido na ficha da pesagem").waitFor();
    await tap("Restaurar cenários");
    assert.equal(await center.locator(".issue-toggle").count(), 4);
    for (const i of [1, 2, 3]) {
      await center.locator(".issue-toggle").nth(i).tap();
      await center.locator(".compare-row").first().waitFor();
    }
    await center.getByText(/Brinco em uso/).waitFor();
    await tap("Fechar central");
    await visit("Rebanho");
    await p.getByRole("heading", { name: "Visão geral do rebanho" }).waitFor();
    assert(!(await p.locator(".herd-total").isVisible()));
    await inspect("rebanho");
    await p.locator(".field-nav button").filter({ hasText: "Animais" }).tap();
    await p.getByRole("searchbox", { name: "Buscar animal" }).fill("D-101");

    await p.locator("button.herd-row:visible").first().tap();
    await p.getByRole("heading", { name: "Brinco D-101" }).waitFor();
    await visit("Visão geral");
    await visit("Rebanho");
    await p.getByRole("heading", { name: "Brinco D-101" }).waitFor();
    await p.locator(".field-hero button").first().tap();
    assert.equal(
      await p.getByRole("searchbox", { name: "Buscar animal" }).inputValue(),
      "D-101",
    );
    await tap("Novo animal");
    await tap("Coletivo");
    await p.locator("textarea:visible").waitFor();
    await tap("Lotes");
    await p
      .locator("button.lot-row:visible")
      .filter({ hasText: "Cedro" })
      .tap();
    await p.locator(".lot-tabs button").filter({ hasText: "Animais" }).tap();
    await p.setViewportSize({ width: 390, height: 844 });
    await inspect("integrantes");
    await tap("Pesagens");
    await p.getByRole("heading", { name: "Histórico de pesagens" }).waitFor();
    await p
      .locator(".field-nav button")
      .filter({ hasText: "Movimentações" })
      .tap();
    await inspect("movimentos");
    await visit("Caderno de campo");
    await inspect("caderno", false);
    await tap("Consultar animais");
    await p.getByRole("searchbox", { name: "Buscar animal" }).waitFor();
    await visit("Visão geral");
    await chooseTheme(p, "Automático");
    await p.emulateMedia({ colorScheme: "dark" });
    await checkTheme(p, "dark");
    assert.deepEqual(errors, []);
    if (!dark)
      assert.deepEqual(await p.evaluate(() => indexedDB.databases()), []);
    await ctx.close();
  }
} finally {
  await browser.close();
}
