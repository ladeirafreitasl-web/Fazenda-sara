/* global document, innerWidth, scrollTo */
import assert from "node:assert/strict";
import { log } from "node:console";
import { mkdirSync, readFileSync } from "node:fs";
import { env } from "node:process";
import { chromium } from "playwright-core";

const pasta = ".npm-cache/085";
const html = readFileSync(pasta + "/previa/index.html");
const navegador = await chromium.launch({
  executablePath: env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  const contexto = await navegador.newContext({
    offline: true,
    hasTouch: true,
    isMobile: true,
    locale: "pt-BR",
    reducedMotion: "reduce",
    viewport: { width: 834, height: 1112 },
  });
  const p = await contexto.newPage();
  const erros = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") erros.push(m.text().slice(0, 160));
  });
  const url = "http://galeria.invalid/";
  await contexto.route("**/*", (r) => {
    if (r.request().url() === url)
      return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    erros.push("Solicitação externa: " + r.request().url().slice(0, 90));
    return r.abort();
  });
  await p.goto(url);
  await p.locator(".comparacao").waitFor();
  const clicar = (nome) =>
    p.getByRole("button", { name: nome, exact: true }).tap();
  const largura = async (w, h = w < 650 ? 844 : w < 1000 ? 1112 : 880) => {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
    });
    const cortes = await p.evaluate(() => {
      const falhas = [];
      if (document.documentElement.scrollWidth > innerWidth)
        falhas.push("página");
      for (const el of document.querySelectorAll(
        "button,.estados,.comparacao,dialog[open],.segmentos,.menu-ensaio,.prova",
      )) {
        if (!el.offsetWidth) continue;
        if (
          el.scrollWidth > el.clientWidth + 1 &&
          !el.classList.contains("prova")
        )
          falhas.push(el.className || el.textContent.slice(0, 30));
        if (
          el.matches("button") &&
          (el.offsetHeight < 44 || el.offsetWidth < 44)
        )
          falhas.push("toque em " + el.outerHTML.slice(0, 75));
      }
      return falhas;
    });
    assert.deepEqual(cortes, [], w + " px · " + cortes.join("; "));
  };
  async function captura(nome) {
    if (env.VDA_SCREENSHOTS !== "1") return;
    mkdirSync(pasta + "/capturas", { recursive: true });
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({
      path: pasta + "/capturas/" + nome + ".png",
      fullPage: true,
      animations: "disabled",
    });
  }
  const familia = async (indice) =>
    p.locator("main .familias:visible button").nth(indice).tap();
  for (const tema of ["claro", "escuro"]) {
    if (tema === "escuro") await clicar("Usar tema escuro");
    await p
      .locator(
        'html[data-theme="' + (tema === "claro" ? "light" : "dark") + '"]',
      )
      .waitFor();
    assert.equal(await p.locator(".comparacao tbody tr").count(), 13);
    assert.equal(await p.locator(".comparacao td svg").count(), 39);
    assert.equal(await p.locator(".inspecao [data-estado]").count(), 4);
    for (const medida of [20, 24, 28, 32]) {
      await clicar(medida + " px");
      const desenhos = await p
        .locator(".comparacao td svg")
        .evaluateAll((svgs) =>
          svgs.map((el) => {
            const area = el.getBoundingClientRect(),
              marca = el.getBBox();
            const limite = el.viewBox.baseVal.width;
            return [
              area.width,
              area.height,
              marca.width > 0 &&
                marca.height > 0 &&
                marca.x >= 0 &&
                marca.y >= 0 &&
                marca.x + marca.width <= limite &&
                marca.y + marca.height <= limite,
              el.innerHTML,
            ];
          }),
        );
      for (const [w, h, dentro] of desenhos)
        assert.deepEqual([w, h, dentro], [medida, medida, true]);
      assert.equal(new Set(desenhos.map((d) => d[3])).size, 39);
      for (const w of [320, 360, 390, 600, 760, 768, 834, 1024, 1366])
        await largura(w);
    }
    await clicar("28 px");
    await clicar("Rebanho · Gravura");
    await largura(834);
    await captura("comparar-tablet-" + tema);
    await largura(390);
    await captura("comparar-celular-" + tema);
    await clicar("Reprodução · Geométrica");
    const modal = p.getByRole("dialog");
    await modal.waitFor();
    assert.equal(await modal.locator("h2").innerText(), "Reprodução");
    await largura(320);
    await modal.getByRole("button", { name: "Próximo módulo" }).tap();
    assert.equal(await modal.locator("h2").innerText(), "Sanidade");
    await clicar("Fechar detalhe");
    await clicar("Menu lateral");
    for (const [i, f] of ["Atual", "A", "B"].entries()) {
      await familia(i);
      const itens = p.locator(".menu-ensaio nav button");
      assert.equal(await itens.count(), 13);
      assert.equal(
        await p.locator('.menu-ensaio svg[data-proposta="' + f + '"]').count(),
        i ? 13 : 0,
      );
      await clicar("Rebanho");
      assert.equal(
        await p.locator(".menu-ensaio [aria-current] span").innerText(),
        "Rebanho",
      );
      for (const w of [320, 390, 768, 834, 1180]) await largura(w);
      if (i) {
        await largura(834);
        await captura("menu-" + f + "-" + tema);
      }
    }
    await clicar("Dashboard");
    for (const [i, f] of ["Atual", "A", "B"].entries()) {
      await familia(i);
      assert.equal(
        await p.locator('.dashboard svg[data-proposta="' + f + '"]').count(),
        i ? 7 : 0,
      );
      assert.equal(await p.locator(".chart-total strong").innerText(), "480");
      assert.equal(
        await p.locator(".phase-chart circle[data-phase]").count(),
        3,
      );
      for (const w of [320, 390, 834, 1024]) await largura(w);
      if (i) await captura("painel-" + f + "-" + tema);
    }
    await clicar("Simular distribuição");
    await p.getByLabel("Animais em Recria").fill("240");
    await familia(1);
    assert.equal(await p.locator(".chart-total strong").innerText(), "552");
    await clicar("Restaurar");
    await clicar("Encerrar");
    await clicar("Comparar");
    log(
      tema,
      "· comparação, 4 tamanhos, 3 famílias, menu, painel, restauração e toque OK",
    );
  }
  assert.deepEqual(erros, []);
  log("HTML autocontido, sem rede ou erros no navegador.");
} finally {
  await navegador.close();
}
