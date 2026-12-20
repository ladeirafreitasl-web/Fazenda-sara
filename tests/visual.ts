// Usar após npm run build. Instalação em perfil descartável, só em loopback.
import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { checkScreen, folder } from "./appearance";

const manifestId = "http://127.0.0.1:4397/";
const site = await preview({
  preview: { host: "127.0.0.1", port: 4397, strictPort: true },
});
mkdirSync(".npm-cache", { recursive: true });
const home = mkdtempSync(resolve(".npm-cache/visual-chrome-"));
const context = await chromium.launchPersistentContext(home + "/user", {
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
  locale: "pt-BR",
  env: {
    HOME: home,
    PATH: process.env.PATH,
    XDG_CONFIG_HOME: home + "/config",
    XDG_DATA_HOME: home + "/data",
    XDG_CACHE_HOME: home + "/cache",
  },
});
try {
  const page = context.pages()[0];
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  await page.goto(manifestId);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.getByText("Dados de demonstração").waitFor();

  for (const [width, height, label] of [
    [320, 640, "compacto"],
    [390, 844, "celular"],
    [834, 1112, "tablet"],
    [1024, 768, "paisagem"],
    [1440, 980, "desktop"],
  ] as const) {
    await page.setViewportSize({ width, height });
    await checkScreen(page, "dashboard-" + label);
    if (width < 1024) {
      await page.getByLabel("Abrir menu").click();
      await page.getByLabel("Fechar menu").waitFor();
      const shortcut = page.getByRole("dialog").getByRole("link", {
        name: "Caderno de campo",
      });
      const bounds = await shortcut.boundingBox();
      assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= height);
      await checkScreen(page, "menu-" + label, false);
      await page.keyboard.press("Escape");
    } else {
      await page.getByLabel("Recolher menu").click();
      await page.getByLabel("Expandir menu").click();
    }
  }
  await page.getByRole("button", { name: "Rebanho", exact: true }).click();
  await page.getByRole("link", { name: "Abrir caderno de campo" }).waitFor();
  await checkScreen(page, "dialogo", false);
  await page.keyboard.press("Escape");
  assert.deepEqual((await cdp.send("Page.getAppManifest")).errors, []);
  assert.deepEqual(
    (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors,
    [],
  );
  const manifest = await (
    await page.request.get(manifestId + "manifest.webmanifest")
  ).json();
  assert.equal(manifest.name, "AGROPECUÁRIA VALE DAS ARARAS");
  assert.equal(manifest.short_name, "Vale das Araras");
  assert.equal(manifest.theme_color, "#121411");
  assert.equal(manifest.background_color, "#F4F0E7");
  assert.equal(manifest.display, "standalone");
  assert.equal(
    manifest.icons.find((i: { purpose: string }) => i.purpose === "maskable")
      .sizes,
    "512x512",
  );
  const resources = await page.evaluate(
    async (icons: { src: string; sizes: string }[]) => {
      const results = [];
      for (const { src, sizes } of icons) {
        const img = new Image();
        img.src = src;
        await img.decode();
        if (sizes && sizes !== img.naturalWidth + "x" + img.naturalHeight)
          throw Error(src);
        results.push(src);
      }
      return results;
    },
    [
      ...manifest.icons,
      { src: "/apple-touch-icon.png", sizes: "180x180" },
      { src: "/favicon.svg", sizes: "" },
      { src: "/marca.svg", sizes: "" },
    ],
  );
  assert(
    resources.includes("/icon-192.png") && resources.includes("/icon-512.png"),
  );
  await cdp.send("PWA.install", {
    manifestId,
    installUrlOrBundleUrl: manifestId,
  });
  try {
    await cdp.send("PWA.getOsAppState", { manifestId });
    await cdp.send("PWA.changeAppUserSettings", {
      manifestId,
      displayMode: "standalone",
    });
    const opened = context.waitForEvent("page", { timeout: 10000 });
    await cdp.send("PWA.launch", { manifestId });
    const installed = await opened;
    await installed
      .getByText("Dados de demonstração")
      .waitFor({ timeout: 10000 });
    assert(
      await installed.evaluate(
        () => matchMedia("(display-mode: standalone)").matches,
      ),
    );
    console.log("PWA instalada e aberta em janela independente no Chromium.");
    await installed.close();
  } finally {
    await cdp.send("PWA.uninstall", { manifestId });
  }
  await page.goto(manifestId + "icon-512.png");
  if (process.env.VDA_SCREENSHOTS === "1")
    await page.locator("img").screenshot({ path: folder + "/icone.png" });
  assert.deepEqual(errors, []);
} finally {
  await context.close();
  await site.close();
  rmSync(home, { recursive: true, force: true });
}
