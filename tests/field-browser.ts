import { chromium } from "playwright-core";
import { build, preview } from "vite";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { TOTP } from "otpauth";

export async function fieldBrowser(
  publicKey: CryptoKey,
  login: { device_id: string; code: string; password: string },
  factor: TOTP,
  lastUse: number,
) {
  const key = await crypto.subtle.exportKey("jwk", publicKey);
  const outDir = ".npm-cache/live-pwa";
  await build({
    logLevel: "error",
    build: { outDir },
    define: {
      "import.meta.env.VITE_OFFLINE_PUBLIC_X": JSON.stringify(key.x),
      "import.meta.env.VITE_OFFLINE_PUBLIC_Y": JSON.stringify(key.y),
    },
  });
  const site = await preview({
    build: { outDir },
    preview: { port: 4396, host: "127.0.0.1", strictPort: true },
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
    headless: true,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1024, height: 1080 },
      locale: "pt-BR",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    page.on("response", (r) => {
      if (r.url().includes("/api/") && r.status() >= 400)
        console.error(new URL(r.url()).pathname, r.status());
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.name));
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
    async function enter() {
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
      await fill("phrase", phrase);
      await click("Abrir e sincronizar");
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
      await page.mouse.move(1, 1);
      await wait(200);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        name + " excede a largura",
      );
      if (process.env.VDA_SCREENSHOTS === "1") {
        mkdirSync("docs/capturas", { recursive: true });
        await page.screenshot({
          path: "docs/capturas/" + name + ".png",
          fullPage: true,
          animations: "disabled",
        });
      }
    };
    await page.goto("http://127.0.0.1:4396/campo");
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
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
    await click("Lotes");
    await fill("code", "T01");
    await fill("name", "Lote de teste");
    await click("Criar lote");
    await shown("Registro salvo no aparelho.");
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
    await select("sex", "F");
    await fill("breed", "Nelore");
    await fill("category", "Novilha");
    await select("phase", "Recria");
    await fill("origin", "Entrada de teste");
    await click("Cadastrar no aparelho");
    await shown("Animal salvo no aparelho.");
    await click("Novo animal");
    await click("Coletivo");
    await page.locator("textarea").fill("T-102, T-103, T-104");
    await select("sex", "M");
    await fill("breed", "Angus");
    await fill("category", "Garrote");
    await select("phase", "Engorda");
    await click("Cadastrar grupo");
    await shown("3 animais salvos no aparelho.");
    await page.getByText("T-101", { exact: true }).click();
    await click("Editar ficha");
    await fill("tag", "T-110");
    await click("Salvar alterações");
    await shown("Brinco T-110");
    await click("Movimentações");
    await fill("reason", "Movimentação de teste");
    await click("Registrar movimentação");
    await shown(/.*Sem lote → Lote de teste.*/);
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
    await context.setOffline(false);
    await page.reload();
    await enter();
    await shown("T-110");
    await shown("Fila em dia");
    await capture("rebanho-tablet", 900);
    await capture("rebanho-celular", 390);
    await capture("rebanho-desktop", 1440);
    await page.getByRole("searchbox").fill("T-101");
    assert.equal(await page.locator("button.herd-row").count(), 1);
    await click("Filtros");
    await page
      .getByRole("combobox", { name: "Raça", exact: true })
      .selectOption("Nelore");
    await page.getByText("T-110", { exact: true }).click();
    await capture("ficha-tablet", 960);
    await capture("ficha-celular", 360);
    await click("Identificação");
    await shown("Brinco T-101");
    await click("Histórico de operações");
    await capture("historico-celular", 390);
    await click("Indicadores");
    await shown("Engorda");
    await shown("Recria");
    await capture("indicadores-tablet", 960);
    await click("Rebanho");
    await page.getByText("T-102", { exact: true }).click();
    await click("Registrar saída");
    await fill("reason", "Baixa de teste");
    await click("Confirmar saída");
    await shown("Encerrado");
    await click("Sincronizar");
    await shown("Sincronização confirmada.");
    assert.deepEqual(errors, []);
    console.log(
      "Chromium · reconexão, reenvio, leituras, busca e telas de 360 a 1440 px passaram.",
    );
  } finally {
    await browser.close();
    site.httpServer.close();
  }
}
