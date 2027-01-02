import { checkScreen, checkTheme, chooseTheme } from "./appearance";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import assert from "node:assert/strict";
import { signPermit } from "../server/auth";
const id = () => crypto.randomUUID();
const keys = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);
const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
const outDir = ".npm-cache/test-pwa";
await build({
  logLevel: "warn",
  build: { outDir },
  define: {
    "import.meta.env.VITE_OFFLINE_PUBLIC_X": JSON.stringify(jwk.x),
    "import.meta.env.VITE_OFFLINE_PUBLIC_Y": JSON.stringify(jwk.y),
  },
});
const site = await preview({
  build: { outDir },
  preview: { port: 4395, host: "127.0.0.1", strictPort: true },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
  headless: true,
});
const url = "http://127.0.0.1:4395/campo";
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "pt-BR",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 90)));
  const property_id = id(),
    actor_id = id();
  let device_id = "";
  const phrase = id();
  const records: object[] = [],
    animals: object[] = [],
    weights: object[] = [];
  await ctx.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const d = route.request().postDataJSON();
    const send = (json: unknown) =>
      route.fulfill({ json, headers: { "cache-control": "no-store" } });
    if (path === "/api/session") {
      device_id = d.device_id;
      return send({
        csrf: id(),
        device_id,
        actor_id,
        properties: [{ id: property_id, name: "Teste de campo" }],
      });
    }
    if (path === "/api/sync/handshake")
      return send({
        permit: await signPermit(
          {
            property_id,
            actor_id,
            device_id,
            owner: false,
            valid_until: Math.floor(Date.now() / 1000) + 1800,
            permissions: [
              "animals.read",
              "animals.offline",
              "animals.create",
              "weights.read",
              "weights.create",
              "weights.offline",
            ],
            access_revision: "1.1.1",
          },
          keys.privateKey,
        ),
      });
    if (
      path === "/api/sync/reviews" ||
      path === "/api/sync/reviews-v2" ||
      path === "/api/sync/reviews-v3"
    )
      return send([]);
    if (path === "/api/sync/push") {
      if (d.kind === "register") {
        const {
          id,
          sex,
          born_on,
          entered_on,
          phase,
          breed,
          category,
          origin,
          sire,
          dam,
          reason,
          exit_on,
        } = d.data;
        const age = {
          date_precision: d.data.date_precision,
          approx_age_months: d.data.approx_age_months,
          age_reference_on: d.data.age_reference_on,
        };
        const details = {
          ...age,
          entered_on,
          phase,
          breed,
          category,
          origin,
          sire,
          dam,
          reason,
          exit_on,
        };
        animals.push({
          id,
          sex,
          born_on,
          ...age,
          version: "1",
          status: "active",
        });
        records.push({
          ...details,
          sex,
          born_on,
          animal_id: id,
          version: "1",
          at: d.occurred_at,
          action: d.kind,
          op_id: d.op_id,
        });
      } else
        weights.push({
          id: d.data.id,
          animal_id: d.data.animal_id,
          weight_kg: d.data.weight_kg,
          occurred_at: d.occurred_at,
        });
      return send({
        op_id: d.op_id,
        status: "applied",
        id: d.data.id,
        seq: String(animals.length + weights.length),
      });
    }
    if (
      path === "/api/sync/animals-v2" ||
      path === "/api/sync/animals-v3" ||
      path === "/api/sync/animals-v4"
    )
      return send({
        animals,
        records,
        weights,
        seq: String(animals.length + weights.length),
      });
    return send({ ok: true });
  });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.locator("input[name=" + name + "]").fill(value);
  async function enter() {
    await fill("code", id().slice(0, 8));
    await fill("password", id());
    await click("Entrar");
    await page.getByText("Preparar para o campo").waitFor();
    await fill("phrase", phrase);
    await click("Abrir e sincronizar");
    await page.getByText("Novo animal", { exact: true }).waitFor();
  }
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await enter();
  await chooseTheme(page, "Tema escuro");
  await checkScreen(page, "lista-inicial-escuro");
  await checkTheme(page, "dark");
  await ctx.setOffline(true);
  await page.reload();
  await fill("phrase", phrase);
  await click("Desbloquear cópia local");
  await click("Novo animal");
  await page.locator("select[name=sex]").selectOption("F");
  await click("Cadastrar no aparelho");
  await page.getByText(/Animal salvo no aparelho/).waitFor();
  await click("Pesagens");
  await page.getByRole("combobox", { name: "Animal", exact: true }).click();
  await page.getByRole("option").first().click();
  await fill("kg", "375,250");
  await click("Registrar no aparelho");
  await page.getByText(/Pesagem salva no aparelho/).waitFor();
  // Trocar aparência não pode desmontar o caderno nem reescrever a fila.
  const pending = page.getByRole("button", { name: "2 pendências" });
  await pending.waitFor();
  await checkTheme(page, "dark");
  await checkScreen(page, "pendencias-escuro");
  await chooseTheme(page, "Tema claro");
  await checkTheme(page, "light");
  await pending.waitFor();
  await checkScreen(page, "pendencias-claro");
  // A demonstração no mesmo perfil não pode usar os registros ou gravar na fila.
  await click("Indicadores");
  await page.getByText("Fases produtivas").waitFor();
  await page.getByText("Sem animais ativos confirmados.").first().waitFor();
  assert.equal(await page.locator(".simulation, .phase-counter").count(), 0);
  const demoPage = await ctx.newPage();
  await demoPage.goto(new URL("/", url).href);
  await demoPage.getByRole("button", { name: "Simular distribuição" }).click();
  await demoPage.getByLabel("Animais em Recria").fill("240");
  assert.equal(
    await demoPage.locator(".chart-total strong").innerText(),
    "245",
  );
  await demoPage.close();
  await pending.waitFor();
  await page.reload();
  await checkTheme(page, "light");
  await fill("phrase", phrase);
  await click("Desbloquear cópia local");
  await pending.waitFor();
  // O perfil da API simulada não tem acesso aos lotes, mesmo com o cofre aberto.
  assert.equal(
    await page.getByRole("button", { name: "Lotes", exact: true }).count(),
    0,
  );
  await click("Pesagens");
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
  }
  await ctx.setOffline(false);
  await page.reload();
  await enter();
  assert.equal(animals.length, 1);
  assert.equal(weights.length, 1);
  await click("Indicadores");
  await page.locator(".chart-total strong").waitFor();
  assert.equal(await page.locator(".chart-total strong").innerText(), "1");
  assert.equal(await page.locator(".simulation, .phase-counter").count(), 0);
  const unclassified = page.locator(
    '.chart-key li[data-phase="Sem informação"]',
  );
  assert.equal(await unclassified.locator("strong").innerText(), "1");
  assert.equal(await unclassified.locator("small").innerText(), "100%");
  await checkScreen(page, "distribuicao-confirmada");
  await chooseTheme(page, "Tema escuro");
  for (const width of [390, 834]) {
    await page.setViewportSize({ width, height: 900 });
    await checkScreen(page, "distribuicao-confirmada-" + width);
  }
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    return (
      await Promise.all(
        names.map(
          async (key) =>
            (await (await caches.open(key)).keys()).filter((r) =>
              new URL(r.url).pathname.startsWith("/api"),
            ).length,
        ),
      )
    ).reduce((a, b) => a + b, 0);
  });
  assert.equal(cached, 0);
  assert.deepEqual(errors, []);
  console.log(
    "PWA OK (API simulada): login, recarga offline, animal, pesagem, retorno e envio, 360/768/1440, zero /api no cache.",
  );
} finally {
  await browser.close();
  site.httpServer.close();
}
