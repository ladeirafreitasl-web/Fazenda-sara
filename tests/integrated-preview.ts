import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { chooseTheme, checkTheme, checkScreen } from "./appearance";

const dir = ".npm-cache/c091";
const html = readFileSync(dir + "/previa/index.html", "utf8");
assert.doesNotMatch(html, /fetch\(|indexedDB|serviceWorker|\/api\//);
mkdirSync(dir + "/shots", { recursive: true });
const browser = await chromium.launch({
  env: {
    ...process.env,
    LANG: "pt_BR.UTF-8",
    LANGUAGE: "pt_BR",
    LC_ALL: "pt_BR.UTF-8",
  },
  args: ["--lang=pt-BR"],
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
        if (area === "rebanho") {
          const rows = await p
            .locator(".embedded-field .field-nav button")
            .evaluateAll((buttons) => {
              const counts = new Map<number, number>();
              for (const b of buttons) {
                const y = b.getBoundingClientRect().top;
                counts.set(y, (counts.get(y) ?? 0) + 1);
              }
              return [...counts.values()];
            });
          assert.deepEqual(
            rows,
            width <= 615 ? [3, 2] : [5],
            "Distribuição da navegação em " + width,
          );
        }
        const over = await p.evaluate(() =>
          [
            ...document.querySelectorAll<HTMLElement>(
              ".weighing-log,.weighing-form,.animal-picker,.header-inner,.field-ui,.quick-field,.field-nav,.lot-board,.lot-board *, .profile,.profile *:not(svg *):not(select), .field-hero,.ledger,.ledger button,.sync-center,.sync-center section",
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
    const counts = async (area: string) =>
      p.locator(area + " .chart-key strong").allTextContents();
    assert.deepEqual(await counts(".dashboard"), ["3", "1", "1", "1"]);
    assert.equal(
      await p.locator(".dashboard .herd-total strong").innerText(),
      "6",
    );
    assert.equal(
      await p.locator(".dashboard .metric:not(.tasks) strong").innerText(),
      "3",
    );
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
    assert.deepEqual(
      await counts(".embedded-field"),
      await counts(".dashboard"),
    );
    await inspect("rebanho");
    await p.locator(".field-nav button").filter({ hasText: "Animais" }).tap();
    const general = p.locator(".herd-directory");
    assert.equal(await general.locator("button.herd-row").count(), 6);
    const row = general.locator("button.herd-row").filter({ hasText: "D-104" });
    await row.getByText("310,25 kg").waitFor();
    await row.getByText("Cedro").waitFor();
    await general.getByText("Sem peso").waitFor();
    await inspect("animais");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({
      path: dir + "/shots/animais-celular-" + theme + ".png",
      fullPage: true,
      animations: "disabled",
    });
    await p.setViewportSize({ width: 834, height: 1112 });
    await p.getByRole("searchbox", { name: "Buscar animal" }).fill("D-101");

    await p.locator("button.herd-row:visible").first().tap();
    await p.getByRole("heading", { name: "Brinco D-101" }).waitFor();
    await inspect("ficha");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({
      path: dir + "/shots/ficha-celular-" + theme + ".png",
      fullPage: true,
      animations: "disabled",
    });
    const ficha = async (name: string) =>
      p
        .locator(".profile .sections")
        .getByRole("button", { name, exact: true })
        .tap();
    await ficha("Dados cadastrais");
    await inspect("cadastro-ficha", false);
    await ficha("Pesagens");
    await p.locator(".weight-trend").waitFor();
    const chart = await p.locator(".weight-trend > svg").boundingBox();
    assert(
      chart && chart.width > 240 && chart.height > 60,
      "O gráfico precisa ocupar a largura da ficha",
    );
    await p.locator(".performance").getByText("0,400 kg/dia").waitFor();
    await p
      .locator(".performance")
      .getByText("+10 kg", { exact: true })
      .waitFor();
    await tap("Pesagem anterior");
    await p.locator(".trend-focus").getByText("477,5 kg").waitFor();
    await tap("Próxima pesagem");
    await p.locator(".trend-focus").getByText("487,5 kg").waitFor();
    await p.setViewportSize({ width: 834, height: 1112 });
    await inspect("desempenho");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({
      path: dir + "/shots/desempenho-celular-" + theme + ".png",
      animations: "disabled",
      fullPage: true,
    });
    await ficha("Identificações");
    await p.getByText("Brinco ANT-101", { exact: true }).waitFor();
    await tap("Alterar Brinco D-101");
    await p.locator(".id-edit input").fill("ANT-101");
    await tap("Simular substituição");
    await p.getByText(/Este código já consta/).waitFor();
    await p.locator(".id-edit input").fill("D-NEW");
    await inspect("identificacoes");
    await tap("Simular substituição");
    await p.getByRole("heading", { name: "Brinco D-NEW" }).waitFor();
    await tap("Alterar Chip RFID 000101");
    await p.locator(".id-edit select").selectOption("primary");
    await tap("Simular definição de principal");
    await p.getByRole("heading", { name: "Chip RFID 000101" }).waitFor();
    await tap("Alterar Chip RFID 000101");
    await p.locator(".id-edit select").selectOption("lost");
    await tap("Simular perda");
    await p.getByRole("heading", { name: "Brinco D-NEW" }).waitFor();
    await ficha("Histórico");
    await p.locator(".timeline").getByText("Perda", { exact: true }).waitFor();
    await inspect("historico");
    await p.setViewportSize({ width: 834, height: 1112 });
    await p.getByRole("button", { name: /Central de sincronização/ }).tap();
    await tap("Restaurar cenários");
    await tap("Fechar central");
    await visit("Visão geral");
    await visit("Rebanho");
    await p.getByRole("heading", { name: "Brinco D-101" }).waitFor();
    await p.locator(".field-hero button").first().tap();
    assert.equal(
      await p.getByRole("searchbox", { name: "Buscar animal" }).inputValue(),
      "D-101",
    );
    await general.getByRole("searchbox").fill("");
    await general.getByRole("button", { name: "Filtros" }).tap();
    const birthFilter = general.getByLabel("Nascimento", { exact: true });
    for (const [label, count] of [
      ["Data exata", 1],
      ["Data estimada", 2],
      ["Desconhecido", 1],
      ["Precisão não informada", 1],
      ["Idade aproximada", 1],
    ] as const) {
      await birthFilter.selectOption({ label });
      assert.equal(await general.locator("button.herd-row").count(), count);
    }
    await general
      .getByLabel("Idade", { exact: true })
      .selectOption({ label: "13 a 24 meses" });
    await row.waitFor();
    await inspect("filtros");
    await row.tap();
    await p
      .locator(".profile .facts")
      .getByText(/14 meses em/)
      .waitFor();
    await inspect("idade");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.screenshot({
      path: dir + "/shots/idade-celular-" + theme + ".png",
      animations: "disabled",
      fullPage: true,
    });
    await p.setViewportSize({ width: 834, height: 1112 });
    await tap("Editar ficha");
    await p.locator('[name="approx_age_months"]').fill("15");
    await p.locator(".birth-fields legend").tap();
    await inspect("edicao");
    await tap("Simular alterações");
    await p
      .locator(".profile .facts")
      .getByText(/15 meses em/)
      .waitFor();
    await ficha("Histórico");
    await p
      .locator(".timeline")
      .getByText(/14 meses em .* → .*15 meses em/)
      .waitFor();
    await ficha("Pesagens");
    await p.locator(".profile-weighing input").fill("321,123");
    await tap("Simular pesagem");
    await p.locator(".profile-log").getByText("321,123 kg").waitFor();
    await p.locator(".performance .facts").getByText("310,25 kg").waitFor();
    assert.equal(await p.locator(".weight-trend").count(), 0);
    await p.locator(".field-hero button").first().tap();
    await tap("Limpar busca e filtros");
    for (const [label, area, description] of [
      ["D-102", "legado", /precisão não informada/],
      ["D-103", "estimada", /data estimada/],
      ["D-105", "desconhecido", /Desconhecido/],
    ] as const) {
      await general.locator("button.herd-row").filter({ hasText: label }).tap();
      await p.locator(".profile .facts").getByText(description).waitFor();
      await inspect(area);
      await p.locator(".field-hero button").first().tap();
    }
    await tap("Novo animal");
    await tap("Coletivo");
    await p.locator("textarea:visible").fill("NOVO-1, NOVO-2");
    await p.selectOption("select[name=sex]", "M");
    await p.selectOption("select[name=date_precision]", "estimated");
    await p.fill("input[name=born]", "2025-01-10");
    await tap("Simular cadastro coletivo");
    await general.getByText("NOVO-1").waitFor();
    assert.equal(await general.locator("button.herd-row").count(), 8);
    await p.getByRole("button", { name: /Central de sincronização/ }).tap();
    await tap("Restaurar cenários");
    await tap("Fechar central");
    assert.equal(await general.locator("button.herd-row").count(), 6);
    await tap("Lotes");
    await p
      .locator("button.lot-row:visible")
      .filter({ hasText: "Cedro" })
      .tap();
    await p.locator(".lot-tabs button").filter({ hasText: "Animais" }).tap();
    await p.setViewportSize({ width: 390, height: 844 });
    await inspect("integrantes");
    const lotList = p.locator(".lot-members:visible");
    await lotList.getByRole("button", { name: "Filtros" }).tap();
    await lotList
      .getByLabel("Nascimento", { exact: true })
      .selectOption({ label: "Idade aproximada" });
    assert.equal(await lotList.locator("button.herd-row").count(), 1);
    await lotList.getByText("D-104", { exact: true }).waitFor();
    await tap("Pesagens");
    await p.getByRole("heading", { name: "Histórico de pesagens" }).waitFor();
    const stamps = await p
      .locator(".weighing-log time")
      .evaluateAll((times) =>
        times.map((t) => Date.parse(t.getAttribute("datetime")!)),
      );
    assert(stamps.length > 1);
    assert.deepEqual(
      stamps,
      [...stamps].sort((a, b) => b - a),
    );
    const picker = p.getByRole("combobox", { name: "Animal", exact: true });
    await picker.fill("D-104");
    await p.getByRole("option", { name: /D-104/ }).tap();
    await p.locator("input[name=kg]").fill("320,50");
    await inspect("pesagens");
    await picker.fill("D-102");
    assert(
      await p.getByRole("button", { name: "Simular pesagem" }).isDisabled(),
    );
    await picker.press("Enter");
    assert(
      await p.getByRole("button", { name: "Simular pesagem" }).isEnabled(),
    );
    await p
      .locator(".field-nav button")
      .filter({ hasText: "Movimentações" })
      .tap();
    await inspect("movimentos");
    const moveFilter = p.getByRole("searchbox", {
      name: "Buscar animal nas movimentações",
    });
    await moveFilter.fill("D-106");
    await p.locator(".lot-move:visible").first().tap();
    await p
      .locator('.sections button[aria-pressed="true"]')
      .filter({ hasText: "Movimentações" })
      .waitFor();
    await p.locator(".field-hero button").first().tap();
    assert.equal(await moveFilter.inputValue(), "D-106");
    await tap("Nova movimentação");
    await p.getByRole("combobox", { name: /Selecione o animal/ }).fill("D-101");
    await p.getByRole("option", { name: /D-101/ }).tap();
    await p.getByRole("heading", { name: "Brinco D-101" }).waitFor();
    await p.getByRole("button", { name: "Registrar movimentação" }).waitFor();
    await p.locator(".field-hero button").first().tap();
    assert.equal(await moveFilter.inputValue(), "D-106");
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
