import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { checkScreen } from "./appearance";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { buildPrevious, updateOfflineClient } from "./pwa-update";
import { TOTP } from "otpauth";

export async function fieldBrowser(
  publicKey: CryptoKey,
  login: { device_id: string; code: string; password: string },
  factor: TOTP,
  lastUse: number,
) {
  const key = await crypto.subtle.exportKey("jwk", publicKey);
  const outDir = ".npm-cache/live-pwa";
  const define = {
    "import.meta.env.VITE_OFFLINE_PUBLIC_X": JSON.stringify(key.x),
    "import.meta.env.VITE_OFFLINE_PUBLIC_Y": JSON.stringify(key.y),
  };
  const approvedD = process.env.VDA_UPDATE === "09.1-E";
  const approvedC = approvedD || process.env.VDA_UPDATE === "09.1-D";
  const previousC = process.env.VDA_UPDATE === "09.1-C" || approvedC;
  const upgrade = previousC || process.env.VDA_UPDATE === "1";
  await build({ logLevel: "error", build: { outDir }, define });
  const serve = (outDir: string) =>
    preview({
      build: { outDir },
      preview: { port: 4396, host: "127.0.0.1", strictPort: true },
    });
  let site = await serve(upgrade ? await buildPrevious(define) : outDir);
  const profile = mkdtempSync(resolve(".npm-cache/turno-"));
  const errors: string[] = [];
  async function launch() {
    const context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
      headless: true,
      viewport: { width: 1024, height: 1080 },
      locale: "pt-BR",
    });
    context.setDefaultTimeout(12000);
    context.on("response", (r) => {
      if (r.url().includes("/api/") && r.status() >= 400)
        console.error(new URL(r.url()).pathname, r.status());
    });
    context.on("weberror", (e) => errors.push(e.error().name));
    return context;
  }
  let context = await launch();
  try {
    let page = context.pages()[0];
    await page.addInitScript(
      (device) => localStorage.setItem("vda-field-device", device),
      login.device_id,
    );
    const phrase = randomUUID();
    const click = (name: string) =>
      page.getByRole("button", { name, exact: true }).click();
    const fill = (name: string, value: string) =>
      page.locator("input[name=" + name + "]").fill(value);
    const select = (name: string, value: string) =>
      page.locator("select[name=" + name + "]").selectOption(value);
    const shown = (text: string | RegExp) =>
      page.getByText(text, { exact: true }).first().waitFor();
    async function enter(loseReceipt = false) {
      // O provedor rejeita a reutilização do mesmo TOTP. Respeitar o próximo intervalo real.
      while (
        Math.floor(Date.now() / 30000) <= Math.floor(lastUse / 30000) ||
        Date.now() % 30000 > 26500
      )
        await wait(500);
      await fill("code", login.code);
      await fill("password", login.password);
      lastUse = Date.now();
      await fill("otp", factor.generate());
      await click("Entrar");
      await shown("Preparar para o campo");
      if (loseReceipt) {
        // O servidor local grava o comando, mas a primeira resposta não chega ao aparelho.
        const push = "**/api/sync/push";
        let receipt: { op_id: string; status: string } | undefined;
        await page.route(
          push,
          async (route) => {
            const response = await route.fetch();
            receipt = await response.json();
            await route.abort("connectionreset");
          },
          { times: 1 },
        );
        await fill("phrase", phrase);
        await click("Abrir e sincronizar");
        await shown(/Falha temporária de conexão/);
        assert.equal(receipt?.status, "applied");
        const repeated = page.waitForResponse(push);
        await fill("phrase", phrase);
        await click("Abrir e sincronizar");
        assert.deepEqual(await (await repeated).json(), receipt);
        console.log(
          "API real · resposta perdida após gravação e recibo idêntico no reenvio.",
        );
      } else {
        await fill("phrase", phrase);
        await click("Abrir e sincronizar");
      }
      try {
        await shown("Novo animal");
      } catch (error) {
        console.log(
          "Estado da tela",
          await page.getByRole("status").allTextContents(),
        );
        throw error;
      }
    }
    const capture = async (name: string, width: number) => {
      await page.setViewportSize({ width, height: width <= 430 ? 840 : 960 });
      if (!upgrade) {
        await checkScreen(page, name);
      } else {
        await page.evaluate(() => document.fonts.ready.then(() => true));
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name,
        );
      }
    };
    await page.goto("http://127.0.0.1:4396/campo");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await shown("Acesso individual");
    await capture("login-celular", 320);
    await capture("login", 768);
    await enter();
    await click("Propriedade");
    await fill("name", "Ambiente de teste");
    await page.getByLabel("Sistema de produção").fill("Ciclo completo");
    await click("Adicionar área ou instalação");
    await page.locator(".unit select").selectOption("Piquete");
    await page.locator(".unit input").first().fill("Piquete de teste");
    await click("Adicionar referência");
    await page.getByLabel("Referência do documento").fill("Cadastro de teste");
    await click("Salvar configuração");
    await shown("Configuração salva e conferida no servidor.");
    await capture("propriedade-tablet", 920);
    await click("Equipe");
    await click("Consultar funcionários");
    await shown("Nenhum funcionário vinculado.");
    await capture("equipe", 768);
    await click("Lotes");
    await fill("code", "T01");
    await fill("name", "Lote de teste");
    await click("Criar lote");
    await shown("Registro salvo no aparelho.");
    await capture("lotes", 390);
    await click("Sincronizar");
    await shown("Sincronização confirmada.");
    console.log(
      "Chromium · sessão TOTP, propriedade, equipe e lote confirmados.",
    );
    await context.setOffline(true);
    await page.reload();
    await fill("phrase", phrase);
    await click("Desbloquear cópia local");
    await click("Novo animal");
    await fill("tag", "T-101");
    if (!upgrade || approvedC) {
      await select("date_precision", "approximate");
      await fill("approx_age_months", "14");
      await fill("age_reference_on", "2026-01-10");
    } else await fill("born", "2024-02-29");
    await select("sex", "F");
    await fill("breed", "Nelore");
    await fill("category", "Novilha");
    await select("phase", "Recria");
    await fill("origin", "Entrada de teste");
    await capture("cadastro-individual", 390);
    await click("Cadastrar no aparelho");
    await shown("Animal salvo no aparelho.");
    await click("Novo animal");
    await click("Coletivo");
    await page.locator("textarea").fill("T-102, T-103, T-104");
    await select("sex", "M");
    await fill("breed", "Angus");
    if (!upgrade || approvedC) {
      await select("date_precision", "estimated");
      await fill("born", "2025-01-05");
    }
    await fill("category", "Garrote");
    await select("phase", "Engorda");
    await capture("cadastro-coletivo", 834);
    await click("Cadastrar grupo");
    await shown("3 animais salvos no aparelho.");
    await page.getByText("T-101", { exact: true }).click();
    await click("Editar ficha");
    await fill("tag", "T-110");
    await click("Salvar alterações");
    await shown("Brinco T-110");
    if (!upgrade || previousC) {
      await click("Identificações");
      await click("Nova identificação");
      await select("type", "chip");
      await fill("value", "00110-RFID");
      await click("Confirmar inclusão");
      await shown("00110-RFID");
    }
    await click("Movimentações");
    await fill("reason", "Movimentação de teste");
    await click("Registrar movimentação");
    await shown(/Sem lote → T01 · Lote de teste · Movimentação de teste/);
    await capture("movimentacoes", 834);
    await page
      .locator(".sections")
      .getByRole("button", { name: "Pesagens" })
      .click();
    await fill("kg", "310,250");
    await click("Registrar no aparelho");
    await shown("Pesagem salva no aparelho.");
    await capture("pesagem-offline", 390);
    console.log(
      "Chromium · cadastro individual e coletivo, edição, lote e pesagem sem rede passaram.",
    );
    if (upgrade) {
      if (approvedD) {
        await click("Lotes");
        await page.locator("button.lot-row").first().click();
        await click("Editar lote");
        await fill("purpose", "Fila da etapa D");
        await click("Salvar alterações");
        await shown("9 pendências");
      }
      await site.close();
      site = await serve(outDir);
      page = await updateOfflineClient(page);
      await fill("phrase", phrase);
      await click("Desbloquear cópia local");
      await shown(
        approvedD
          ? "9 pendências"
          : previousC
            ? "8 pendências"
            : "7 pendências",
      );
      await shown(
        approvedC ? "14 meses em 10/01/2026" : "Precisão não informada",
      );
      await shown("T-110");
      await click("Pesagens");
      await page
        .getByText(/310,25 kg/)
        .first()
        .waitFor();
      console.log(
        approvedD
          ? "ab208af → atual · atualização offline com 9 pendências, edição do lote e idade aproximada."
          : approvedC
            ? "b053b0a → atual · atualização offline com 8 pendências e idade aproximada."
            : previousC
              ? "f51c668 → atual · atualização offline com 8 pendências e data sem precisão."
              : "Atualização 50da48b → versão atual na mesma origem · nova marca, cofre e 7 pendências verificados sem conexão.",
      );
    } else {
      await shown("8 pendências");
      await context.close();
      context = await launch();
      await context.setOffline(true);
      page = context.pages()[0];
      await page.goto("http://127.0.0.1:4396/campo");
      await fill("phrase", phrase);
      await click("Desbloquear cópia local");
      await shown("8 pendências");
      await shown("14 meses em 10/01/2026");
      await page.getByRole("searchbox").fill("00110-RFID");
      await shown("T-110");
      assert.equal(await page.locator("button.herd-row:visible").count(), 1);
      await click("Pesagens");
      await page
        .getByText(/310,25 kg/)
        .first()
        .waitFor();
      await click("Lotes");
      await page.locator("button.lot-row").first().click();
      await shown(/Nenhum animal confirmado/);
      await click("Animais");
      await shown("T-110");
      await click("Movimentações");
      await shown("Entrada · Pendente");
      await shown(/Fuso da propriedade · America\/Sao_Paulo/);
      await shown("8 pendências");
      console.log(
        "Chromium encerrado e reaberto offline · 8 pendências, edição, chip e peso preservados.",
      );
      await click("Visão geral");
      await click("Editar lote");
      await fill("purpose", "Acompanhamento offline");
      await click("Salvar alterações");
      await shown("Edição pendente");
      await shown("9 pendências");
      await context.close();
      context = await launch();
      await context.setOffline(true);
      page = context.pages()[0];
      await page.goto("http://127.0.0.1:4396/campo");
      await fill("phrase", phrase);
      await click("Desbloquear cópia local");
      await shown("9 pendências");
      await click("Lotes");
      await page.locator("button.lot-row").first().click();
      await page
        .locator(".lot-pending")
        .getByText("Acompanhamento offline")
        .waitFor();
      assert.equal(
        await page
          .locator(".lot-meta")
          .getByText("Acompanhamento offline")
          .count(),
        0,
      );
      console.log(
        "Nova reabertura sem rede · nove operações, incluindo edição pendente de lote, sem antecipar o dado confirmado.",
      );
    }
    await context.setOffline(false);
    await page.reload();
    await enter(!upgrade);
    await shown("T-110");
    await shown("Fila em dia");
    await click("Lotes");
    await page.locator("button.lot-row").first().click();
    if (!upgrade)
      await page
        .locator(".lot-meta")
        .getByText("Acompanhamento offline")
        .waitFor();
    if (approvedD)
      await page.locator(".lot-meta").getByText("Fila da etapa D").waitFor();
    const totals = page.locator(".lot-totals");
    await totals.getByText("310,25 kg", { exact: true }).first().waitFor();
    assert.equal(await totals.getByText("—", { exact: true }).count(), 1);
    await context.setOffline(true);
    await page.reload();
    await fill("phrase", phrase);
    await click("Desbloquear cópia local");
    await click("Lotes");
    await page.locator("button.lot-row").first().click();
    await shown("100%");
    await capture("lote-confirmado-offline", 834);
    await click("Movimentações");
    await shown(/Fuso da propriedade · America\/Sao_Paulo/);
    await shown("Entrada");
    await click("Animais");
    await page.locator(".lot-members").getByText("310,25 kg").waitFor();
    await page.getByRole("searchbox", { name: "Buscar animal" }).fill("T-101");
    await page.locator("button.herd-row").click();
    await shown("Brinco T-110");
    await shown(
      upgrade && !approvedC
        ? "29/02/2024 · precisão não informada"
        : "14 meses em 10/01/2026",
    );
    await click("Voltar ao lote");
    assert.equal(
      await page.getByRole("searchbox", { name: "Buscar animal" }).inputValue(),
      "T-101",
    );
    console.log(
      "Lotes · PWA reaberta sem rede, composição, pesos, brinco anterior e retorno à lista passaram.",
    );
    await context.setOffline(false);
    await page.reload();
    await enter();
    await shown("Fila em dia");
    await capture("rebanho-tablet", 900);
    await capture("rebanho-celular", 390);
    await capture("rebanho-desktop", 1440);
    await page.getByRole("searchbox").fill("T-101");
    assert.equal(await page.locator("button.herd-row").count(), 1);
    await click("Filtros");
    await capture("filtros", 390);
    await page
      .getByRole("combobox", { name: "Raça", exact: true })
      .selectOption("Nelore");
    await page.getByText("T-110", { exact: true }).click();
    await capture("ficha-tablet", 960);
    await capture("ficha-celular", 360);
    await click("Identificações");
    await shown("Brinco T-101");
    if (!upgrade || previousC) await shown("00110-RFID");
    await click("Histórico");
    await capture("historico-celular", 390);
    await click("Indicadores");
    await shown("Engorda");
    await shown("Recria");
    await capture("indicadores-tablet", 960);
    await click("Rebanho");
    await page.getByText("T-102", { exact: true }).click();
    await click("Registrar saída");
    await fill("reason", "Baixa de teste");
    await capture("confirmar-saida", 768);
    await click("Confirmar saída");
    await page
      .locator(".field-hero:visible")
      .getByText(/Encerrado/)
      .waitFor();
    await click("Sincronizar");
    await shown("Sincronização confirmada.");
    if (!upgrade) {
      await context.setOffline(true);
      await click("Lotes");
      await page.locator("button.lot-row:visible").first().click();
      await click("Movimentação coletiva");
      const wizard = page.locator(".group-work");
      await wizard
        .locator(".group-source select")
        .selectOption({ label: "Sem lote · 2 animais" });
      await click("Selecionar todos (3)");
      await click("Continuar");
      await wizard.locator(".lot-create summary").click();
      await wizard.locator("input[name=code]").fill("T02");
      await wizard.locator("input[name=name]").fill("Pastagem");
      await click("Criar lote");
      await wizard
        .getByRole("combobox", { name: "Destino" })
        .selectOption({ label: "T02 · Pastagem · cadastro pendente" });
      await wizard.getByLabel("Motivo").fill("Transferência do grupo");
      await click("Conferir movimentação");
      await wizard.getByRole("checkbox").check();
      await click("Confirmar movimentação");
      await page
        .locator(".group-journal:visible")
        .getByText("Pendente", { exact: true })
        .waitFor();
      await shown("2 pendências");
      await context.close();
      context = await launch();
      await context.setOffline(true);
      page = context.pages()[0];
      await page.goto("http://127.0.0.1:4396/campo");
      await fill("phrase", phrase);
      await click("Desbloquear cópia local");
      await shown("2 pendências");
      await click("Lotes");
      await page
        .locator("button.lot-row:visible")
        .filter({ hasText: "T01" })
        .click();
      await page
        .locator(".lot-totals")
        .getByText("1", { exact: true })
        .first()
        .waitFor();
      await page.locator(".lot-tabs").getByText("Histórico").click();
      await page
        .locator(".group-journal:visible")
        .getByText("Pendente", { exact: true })
        .waitFor();
      await context.setOffline(false);
      await page.reload();
      await enter();
      await shown("Fila em dia");
      await click("Lotes");
      await page
        .locator("button.lot-row:visible")
        .filter({ hasText: "T02" })
        .click();
      await page
        .locator(".lot-totals")
        .getByText("3", { exact: true })
        .waitFor();
      await page.locator(".lot-tabs").getByText("Histórico").click();
      await page
        .locator(".group-journal:visible")
        .getByText("Confirmada", { exact: true })
        .waitFor();
      console.log(
        "PWA coletiva · Chromium fechado e reaberto sem rede. Novo lote e grupo recuperados. Após sincronizar, os três animais estão no destino, com histórico confirmado.",
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "Chromium · reconexão, reenvio, leituras, busca e telas de 360 a 1440 px passaram.",
    );
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
    await site.close();
  }
}
