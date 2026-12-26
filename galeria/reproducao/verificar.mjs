/* global document, innerWidth */
import assert from "node:assert/strict";
import { log } from "node:console";
import { readFileSync } from "node:fs";
import { env } from "node:process";
import { chromium } from "playwright-core";

const html = readFileSync(".npm-cache/reproducao085/previa/index.html", "utf8");
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
const pasta = "galeria/reproducao/avaliacao/";
const browser = await chromium.launch({
  executablePath: env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  const ctx = await browser.newContext({
    offline: true,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    locale: "pt-BR",
  });
  const url = "http://demonstracao.invalid/";
  const erros = [];
  await ctx.route("**/*", (r) => {
    if (r.request().url() === url)
      return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    erros.push(r.request().url().slice(0, 120));
    return r.abort();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => erros.push(e.message.slice(0, 180)));
  p.on("console", (m) => {
    if (m.type() === "error") erros.push(m.text().slice(0, 180));
  });
  const tocar = (name, base = p) =>
    base.getByRole("button", { name, exact: true }).tap();
  const modal = p.locator("dialog.prova-repro");
  const menu = p.locator(".sidebar:visible");
  const id = '[data-motivo="reproducao"]';
  const conferir28 = async (el) => {
    const { width, height } = await el.boundingBox();
    assert.deepEqual([width, height], [28, 28]);
  };
  // A ordem dos atributos do SVG pode mudar quando o React reutiliza um path.
  const lerDesenho = (svg) =>
    svg
      .locator("path, g")
      .evaluateAll((elementos) =>
        JSON.stringify(
          elementos.map((el) => [
            el.getAttribute("d"),
            el.getAttribute("fill"),
            el.getAttribute("transform"),
          ]),
        ),
      );
  const tamanhos = [
    [834, 1112],
    [390, 844],
    [320, 640],
    [844, 390],
    [1366, 900],
  ];
  await p.goto(url);
  await modal.waitFor();
  await p.evaluate(() => document.fonts.ready);
  for (const tema of ["claro", "escuro"]) {
    if (tema === "escuro") await tocar("Tema escuro", modal);
    assert.equal(
      await p.locator("html").getAttribute("data-theme"),
      tema === "escuro" ? "dark" : "light",
    );
    for (const [width, height] of tamanhos) {
      await p.setViewportSize({ width, height });
      await modal.evaluate((el) => (el.scrollTop = 0));
      assert(
        await modal.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (width === 1366)
        await modal.screenshot({ path: pasta + "comparacao-" + tema + ".png" });
      if (width === 834 && tema === "escuro")
        await modal.screenshot({ path: pasta + "tablet.png" });
      if (width === 390 && tema === "claro")
        await modal.screenshot({ path: pasta + "celular.png" });
      let demais;
      const silhuetas = new Set();
      for (const letra of "ABCD") {
        const opcao = modal.getByRole("button", {
          name: new RegExp("^Alternativa " + letra),
        });
        assert(await opcao.evaluate((el) => el.scrollWidth <= el.clientWidth));
        await opcao.tap();
        assert.equal(await opcao.getAttribute("aria-pressed"), "true");
        const ampliado = opcao.locator(":scope > svg");
        assert((await ampliado.boundingBox()).width >= 70);
        const desenho = await lerDesenho(ampliado);
        silhuetas.add(desenho);
        const real = opcao.locator(".nav-link svg");
        await conferir28(real);
        assert.equal(await lerDesenho(real), desenho);
        await tocar("Ver no menu", modal);
        const icone = menu.locator(id);
        await icone.scrollIntoViewIfNeeded();
        await conferir28(icone);
        assert.equal(await icone.getAttribute("data-amostra"), letra);
        assert.equal(await lerDesenho(icone), desenho);
        const outros = await menu
          .locator("[data-motivo]:not([data-amostra])")
          .evaluateAll((lista) => lista.map((svg) => svg.outerHTML));
        assert.equal(outros.length, 12);
        demais ??= outros;
        assert.deepEqual(outros, demais);
        if (width === 834 && tema === "claro")
          await menu.screenshot({ path: pasta + "menu-" + letra + ".png" });
        if (width === 834) {
          await tocar("Reprodução", menu);
          await p
            .locator('.module-masthead [data-amostra="' + letra + '"]')
            .waitFor();
          await tocar("Fechar");
        } else if (width < 1024) await tocar("Fechar menu");
        await tocar("Comparar opções");
        await modal.waitFor();
      }
      assert.equal(silhuetas.size, 4);
      assert.deepEqual(erros, []);
      log(
        tema,
        width,
        height,
        "A B C D · menu 28 px e demais ícones preservados",
      );
    }
    await tocar("Fechar comparação");
    for (const letra of "ABCD") {
      await tocar(letra, p.locator(".troca-085"));
      assert.equal(await menu.locator(id).getAttribute("data-amostra"), letra);
    }
    await tocar("A", p.locator(".troca-085"));
    await tocar("Comparar opções");
  }
  await tocar("Tema claro", modal);
  assert.equal(await p.locator("html").getAttribute("data-theme"), "light");
  assert.deepEqual(erros, []);
} finally {
  await browser.close();
}
