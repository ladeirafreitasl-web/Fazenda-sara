/* global document, innerWidth, innerHeight, scrollTo, indexedDB, getComputedStyle */
import assert from "node:assert/strict";
import { log } from "node:console";
import { mkdirSync, readFileSync } from "node:fs";
import { argv, env } from "node:process";
import { chromium } from "playwright-core";

const final = argv.includes("--final");
const pasta = final
  ? ".npm-cache/final085/previa/"
  : ".npm-cache/gravura085/previa/";
const html = readFileSync(pasta + "index.html", "utf8");
const galeria = final ? null : readFileSync(pasta + "galeria.html", "utf8");
if (final) assert.doesNotMatch(html, /Comparar ícones|Comparar opções/);
else assert.equal(galeria.replace("<body data-galeria>", "<body>"), html);
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
const out = final ? ".npm-cache/final085/capturas" : "galeria/previa/avaliacao";
const browser = await chromium.launch({
  executablePath: env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  const ctx = await browser.newContext({
    offline: true,
    hasTouch: true,
    isMobile: true,
    locale: "pt-BR",
    reducedMotion: "reduce",
    viewport: { width: 834, height: 1112 },
  });
  const url = "http://demonstracao.invalid/";
  const erros = [];
  await ctx.route("**/*", (r) => {
    if (galeria && r.request().url() === url + "galeria.html")
      return r.fulfill({
        contentType: "text/html; charset=utf-8",
        body: galeria,
      });
    if (r.request().url() === url)
      return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    erros.push(r.request().url().slice(0, 120));
    return r.abort();
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => erros.push(e.message.slice(0, 240)));
  p.on("console", (m) => {
    if (m.type() === "error") erros.push(m.text().slice(0, 180));
  });
  const botao = (name, base = p) =>
    base.getByRole("button", { name, exact: true }).tap();
  const link = (name) => p.getByRole("link", { name, exact: true }).tap();
  const voltar = () => p.evaluate(() => scrollTo(0, 0));
  async function tela(width, height) {
    await p.setViewportSize({ width, height });
    await voltar();
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) => i.decode()));
    });
    await dimensoes();
  }
  async function dimensoes() {
    const cortes = await p.evaluate(() => {
      const falhas = [];
      if (document.documentElement.scrollWidth > innerWidth)
        falhas.push("largura da página");
      for (const el of document.querySelectorAll(
        ".fita-085,.comparar-085[open],.comparar-085 button,.fita-085 a,.fita-085 button,.nav-link,.herd-row,.field-nav button",
      )) {
        if (!el.offsetWidth) continue;
        if (el.scrollWidth > el.clientWidth + 1 || el.offsetHeight < 44)
          falhas.push(el.className || el.textContent);
      }
      return falhas;
    });
    assert.deepEqual(
      cortes,
      [],
      JSON.stringify(p.viewportSize()) + " · " + cortes,
    );
    assert.deepEqual(erros, []);
  }
  async function captura(nome, alvo) {
    if (env.VDA_SCREENSHOTS !== "1") return;
    mkdirSync(out, { recursive: true });
    const opts = { path: out + "/" + nome + ".png", animations: "disabled" };
    if (alvo) await alvo.screenshot(opts);
    else await p.screenshot({ ...opts, fullPage: nome.startsWith("painel") });
  }
  const modal = p.locator(".comparar-085[open]");
  async function comparar(tema, width) {
    await botao("Comparar ícones");
    await modal.waitFor();
    const linhas = modal.locator(".linhas-085 button");
    assert.equal(await linhas.count(), 13);
    assert.equal(await linhas.locator("svg").count(), 26);
    assert.equal(await linhas.locator("[data-amostra]").count(), 13);
    if (width === 834 || width === 390) {
      await botao("28 px", modal);
      await botao("Rebanho", modal);
      await modal.locator(".linhas-085").evaluate((el) => (el.scrollTop = 0));
      await captura("galeria-" + width + "-" + tema, modal);
    }
    for (const n of [20, 24, 28, 32]) {
      await botao(n + " px", modal);
      await dimensoes();
      const sizes = await linhas.locator("svg").evaluateAll((list) =>
        list.map((el) => {
          const r = el.getBoundingClientRect();
          const b = el.getBBox();
          const legivel =
            b.width > 0 &&
            b.height > 0 &&
            getComputedStyle(el).visibility === "visible";
          const recorte =
            el.hasAttribute("data-motivo") &&
            (b.x < 0 || b.y < 0 || b.x + b.width > 40 || b.y + b.height > 40);
          return legivel && !recorte && r.height === r.width ? r.width : -1;
        }),
      );
      assert.deepEqual([...new Set(sizes)], [n]);
    }
    await botao("Sanidade", modal);
    await modal.getByRole("heading", { name: "Sanidade" }).waitFor();
    if (width === 834) await captura("comparacao-" + tema, modal);
    await botao("Módulo anterior", modal);
    await modal.getByRole("heading", { name: "Reprodução" }).waitFor();
    await botao("Próximo módulo", modal);
    await modal.getByRole("heading", { name: "Sanidade" }).waitFor();
    await botao("Fechar comparação");
  }
  const menu = p.locator(".sidebar:visible");
  async function conferirMenu() {
    await menu.waitFor();
    const falhas = await menu.evaluate((el) => {
      const erros = [];
      const shortcut = el.querySelector(".field-shortcut");
      const atalho = shortcut.getBoundingClientRect();
      const nav = el.querySelector("nav");
      if (
        atalho.bottom > innerHeight + 0.1 ||
        atalho.top < nav.getBoundingClientRect().bottom - 0.1 ||
        atalho.height < 44 ||
        !shortcut.contains(
          document.elementFromPoint(
            atalho.x + atalho.width / 2,
            atalho.y + atalho.height / 2,
          ),
        )
      )
        erros.push("atalho fora da tela");
      if (
        el.scrollHeight > el.clientHeight + 1 ||
        nav.scrollWidth > nav.clientWidth + 1
      )
        erros.push("rolagem externa ou horizontal");
      const fechar = el.querySelector('[aria-label="Fechar menu"]');
      const marca = el.querySelector(".brand").getBoundingClientRect();
      if (
        marca.right >
        (fechar?.getBoundingClientRect().left ??
          el.getBoundingClientRect().right) +
          0.1
      )
        erros.push("marca sobreposta");
      for (const svg of el.querySelectorAll("[data-motivo]")) {
        const r = svg.getBoundingClientRect();
        if (r.width !== 28 || r.height !== 28) erros.push(svg.dataset.motivo);
      }
      return erros;
    });
    assert.deepEqual(
      falhas,
      [],
      JSON.stringify(p.viewportSize()) + " · " + falhas,
    );
    assert.equal(await menu.locator("[data-motivo]").count(), 13);
  }
  async function testarTroca() {
    await tela(834, 1112);
    for (const anterior of [true, false]) {
      await botao(anterior ? "Anterior" : "Nova");
      assert.equal(
        await p.locator(".herd-total svg[data-amostra]").count(),
        anterior ? 1 : 0,
      );
      assert.equal(
        await p.locator(".agenda [data-amostra]").count(),
        anterior ? 4 : 0,
      );
      await botao("Abrir menu");
      await conferirMenu();
      assert.equal(
        await menu.locator("[data-amostra]").count(),
        anterior ? 13 : 0,
      );
      await botao("Fechar menu");
    }
    await botao("Comparar ícones");
    await botao("Ver no menu", modal);
    await conferirMenu();
    await botao("Fechar menu");
  }
  async function paisagem(tema) {
    for (const [w, h] of [
      [568, 320],
      [844, 375],
      [932, 430],
      [1024, 600],
    ]) {
      await tela(w, h);
      if (w < 1024) await botao("Abrir menu");
      await conferirMenu();
      if (w === 844) await captura("menu-paisagem-" + tema);
      await menu
        .getByRole("button", { name: "Configurações", exact: true })
        .scrollIntoViewIfNeeded();
      await conferirMenu();
      if (w < 1024) await botao("Fechar menu");
    }
  }
  const reproducao = 'svg[data-motivo="reproducao"]:not([data-amostra])';
  const campo = p.locator(".field-nav");
  async function caderno(tema, desenho) {
    await campo.waitFor();
    assert.equal(await campo.locator("svg[data-motivo]").count(), 6);
    assert.equal(await p.locator("button.herd-row").count(), 6);
    await dimensoes();
    if (tema === "escuro") await tela(390, 844);
    await p.locator("button.herd-row").first().tap();
    await p.locator(".sections").waitFor();
    await dimensoes();
    for (const id of ["rebanho", "reproducao", "sanidade"]) {
      assert.equal(
        await p
          .locator('.sections [data-motivo="' + id + '"]:not([data-amostra])')
          .count(),
        1,
      );
    }
    if (final) {
      const abas = p.locator(".sections");
      assert.equal(await abas.locator(reproducao).innerHTML(), desenho);
      await botao("Reprodução", abas);
      await p
        .getByRole("heading", { name: "Reprodução", exact: true })
        .waitFor();
      await captura("ficha-" + tema);
    } else {
      if (tema === "claro") await captura("ficha");
      await botao("Anterior");
      await p.locator('.sections [data-amostra="S1"]').waitFor();
      await botao("Nova");
    }
    await botao("Pesagens", p.locator(".sections"));
    await botao("Indicadores", campo);
    assert.equal(await p.locator(".chart-total strong").innerText(), "6");
    if (final) {
      const grafico = p.locator(".herd-distribution");
      const semFase = grafico.locator('li[data-phase="Sem informação"]');
      assert.equal(await semFase.locator("strong").innerText(), "1");
      assert.equal(await grafico.locator("circle[data-phase]").count(), 4);
      assert.equal(await grafico.locator("pattern").count(), 1);
      await dimensoes();
      await captura("fases-" + tema, grafico);
    }
    for (const area of ["Pesagens", "Lotes", "Propriedade", "Equipe"]) {
      await botao(area, campo);
      await p.getByRole("heading", { name: area, level: 1 }).waitFor();
      await dimensoes();
      if (area === "Propriedade") {
        await botao("Salvar configuração");
        await p.getByText(/Nenhuma alteração foi salva ou enviada/).waitFor();
      }
    }
    await botao("Consultar funcionários");
    await p
      .getByText("Funcionário de demonstração", { exact: false })
      .first()
      .waitFor();
    await p.locator(".sync-state").tap();
    await p
      .getByText(/Cofre DEMONSTRAÇÃO/)
      .first()
      .waitFor();
    await botao("Rebanho", campo);
    await botao("Novo animal");
    await p.locator(".field-ui form").first().waitFor();
    await link(final ? "Voltar ao painel" : "Painel");
    await p.locator(".herd-total").waitFor();
  }
  async function conferirGaleria() {
    await p.goto(url + "galeria.html");
    await modal.waitFor();
    await botao("Usar tema escuro", modal);
    await botao("Usar tema claro", modal);
    for (const row of await modal.locator(".linhas-085 button").all()) {
      await row.tap();
      assert.equal(
        await row.innerText(),
        await modal.locator("h2").innerText(),
      );
      assert.equal(await modal.locator(".par-085 svg").count(), 2);
      assert.equal(
        await modal
          .locator(".menu-real-085 svg")
          .evaluate((el) => el.getBoundingClientRect().width),
        28,
      );
    }
    await botao("Fechar comparação");
  }
  try {
    if (!final) await conferirGaleria();
    await p.goto(url);
    await p.getByText("Dados de demonstração").waitFor();
    for (const tema of ["claro", "escuro"]) {
      await botao("Configurações de aparência");
      await p.getByRole("radio", { name: "Tema " + tema }).tap();
      await botao("Fechar configurações");
      await p.reload();
      await p.locator(".herd-total").waitFor();
      assert.equal(
        await p.locator("html").getAttribute("data-theme"),
        tema === "claro" ? "light" : "dark",
      );
      assert.equal(await p.locator(".agenda [data-motivo]").count(), 4);
      if (!final) await testarTroca();
      await paisagem(tema);
      for (const [w, h] of [
        [320, 640],
        [390, 844],
        [834, 1112],
        [1440, 960],
      ]) {
        await tela(w, h);
        if (w === 834) await captura("painel-" + tema);
        if (w === 1440) await captura("painel-desktop-" + tema);
        if (w === 390) await captura("painel-celular-" + tema);
        if (!final) await comparar(tema, w);
        if (w < 1024) {
          await botao("Abrir menu");
          await p.getByLabel("Fechar menu").waitFor();
          await dimensoes();
          await conferirMenu();
          if (w === 390) await captura("menu-celular-" + tema);
          if (w === 834) await captura("menu-" + tema);
          await botao("Fechar menu");
        } else {
          await conferirMenu();
          await botao("Recolher menu");
          await conferirMenu();
          await botao("Expandir menu");
        }
      }
      await botao("Simular distribuição");
      await p.getByLabel("Animais em Recria").fill("240");
      assert.equal(await p.locator(".herd-total strong").innerText(), "552");
      await botao("Restaurar");
      assert.equal(await p.locator(".chart-total strong").innerText(), "480");
      await p.getByRole("checkbox", { name: /Pesagem do lote/ }).check();
      await botao("Financeiro");
      await p.locator('.module-masthead [data-motivo="financeiro"]').waitFor();
      await botao("Fechar");
      await tela(834, 1112);
      await botao("Abrir menu");
      const desenho = await menu.locator(reproducao).innerHTML();
      if (final) {
        await botao("Reprodução", menu);
        assert.equal(
          await p.locator(".module-masthead").locator(reproducao).innerHTML(),
          desenho,
        );
        await captura("modulo-" + tema);
        await botao("Fechar");
        await botao("Abrir menu");
      }
      if (tema === "claro") {
        await botao("Rebanho", p.locator(".sidebar-mobile"));
        await link("Abrir caderno de campo");
      } else await link("Caderno de campo");
      await caderno(tema, desenho);
      assert.deepEqual(await p.evaluate(() => indexedDB.databases()), []);
      assert.deepEqual(erros, []);
      log(
        tema +
          " · 8 dimensões · " +
          (final ? "Reprodução na ficha e no módulo" : "13 pares × 4 escalas") +
          " · menu, temas, painel e caderno offline OK",
      );
    }
  } catch (err) {
    log(erros, (await p.locator("body").innerText()).slice(-420));
    throw err;
  }
} finally {
  await browser.close();
}
