// Usar após npm run build. Instalação em perfil descartável, só em loopback.
import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { checkScreen, checkTheme, chooseTheme, folder } from "./appearance";

// A máscara da variante escura deve reutilizar os seis traçados originais.
const original = readFileSync("public/marca.svg", "utf8");
const onDark = readFileSync("public/marca-escura.svg", "utf8");
const outlines = (svg: string) => svg.match(/<path\b[^>]+>/g);
assert.equal(outlines(original)?.length, 6);
assert.deepEqual(outlines(onDark), outlines(original));
assert.equal(
  onDark.match(/<svg [^>]+>/)?.[0],
  original.match(/<svg [^>]+>/)?.[0],
);
assert.ok(onDark.includes('stroke="#000" stroke-width="3.6"'));
assert.doesNotMatch(onDark, /<(circle|rect)\b|<path\b[^>]*\bfill=/);

const manifestId = "http://127.0.0.1:4397/";
const site = await preview({
  preview: { host: "127.0.0.1", port: 4397, strictPort: true },
});
mkdirSync(".npm-cache", { recursive: true });
const home = mkdtempSync(resolve(".npm-cache/visual-chrome-"));
const launch = () =>
  chromium.launchPersistentContext(home + "/user", {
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
let context = await launch();
try {
  const page = context.pages()[0];
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.name));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.enable");
  // Exercitar os três estados da agenda com a mesma hora nos dois temas.
  const noon = new Date();
  noon.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(noon);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(manifestId);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.getByText("Dados de demonstração").waitFor();

  await checkTheme(page, "light");
  await page.getByRole("checkbox", { name: /Pesagem do lote/ }).check();
  assert.deepEqual(await page.locator(".task-state").allTextContents(), [
    "Concluída",
    "Atrasada",
    "Pendente",
    "Pendente",
  ]);
  for (const theme of ["claro", "escuro"] as const) {
    if (theme === "escuro") {
      await chooseTheme(page, "Tema escuro");
      await checkTheme(page, "dark");
      assert.equal(await page.locator("input:checked").count(), 1);
    }
    for (const [width, height, label] of [
      [320, 640, "compacto"],
      [390, 844, "celular"],
      [834, 1112, "tablet"],
      [1024, 768, "paisagem"],
      [1440, 980, "desktop"],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.locator(".welcome h2").click();
      await checkScreen(page, "dashboard-" + label + "-" + theme);
      const colors = await page
        .locator('.chart-key li:not([data-phase="Sem informação"])')
        .evaluateAll((rows) =>
          rows.map((row) => {
            const arc = document.querySelector(
              `.phase-chart circle[data-phase="${row.getAttribute("data-phase")}"]`,
            )!;
            const dot = getComputedStyle(
              row.querySelector(".phase-name")!,
              "::before",
            );
            const bar = getComputedStyle(
              row.querySelector(".phase-track span")!,
            );
            return [
              getComputedStyle(arc).stroke,
              dot.backgroundColor,
              bar.backgroundColor,
            ];
          }),
        );
      assert.deepEqual(
        colors.map(([arc]) => arc),
        theme === "claro"
          ? ["rgb(12, 40, 24)", "rgb(66, 95, 44)", "rgb(116, 142, 113)"]
          : ["rgb(56, 118, 73)", "rgb(125, 153, 94)", "rgb(180, 202, 176)"],
        "Paleta aprovada de Cria, Recria e Engorda",
      );
      for (const [arc, dot, bar] of colors) {
        assert.equal(dot, arc);
        assert.equal(bar, arc);
        const [r, g, b] = arc.match(/\d+/g)!.map(Number);
        assert(g > r && g > b, "Esperado tom de verde para " + arc);
      }
      const header = await page.locator(".header-mark").evaluate((el) => {
        const style = getComputedStyle(el);
        return [
          style.backgroundColor,
          style.content.includes("marca-escura.svg"),
        ];
      });
      assert.deepEqual(header, ["rgba(0, 0, 0, 0)", theme === "escuro"]);
      // O degradê ultrapassa os limites da grade, sem moldura ou recorte.
      const landscape = await page
        .locator(".herd-summary")
        .evaluate(async (el) => {
          const style = getComputedStyle(el);
          const art = getComputedStyle(el.querySelector(".herd-print")!);
          const image = new Image();
          image.src = art.backgroundImage.split('"')[1];
          await image.decode();
          return {
            transparent:
              style.backgroundColor === "rgba(0, 0, 0, 0)" &&
              style.backgroundImage === "none",
            clipped: style.overflow !== "visible",
            framed:
              style.borderRadius !== "0px" ||
              style.borderWidth !== "0px" ||
              style.boxShadow !== "none",
            subtle:
              Number(art.opacity) > 0 &&
              Number(art.opacity) < 0.7 &&
              !art.filter.includes("blur("),
            feathered:
              art.maskImage !== "none" &&
              getComputedStyle(el, "::before").maskImage !== "none",
          };
        });
      assert.deepEqual(
        landscape,
        {
          transparent: true,
          clipped: false,
          framed: false,
          feathered: true,
          subtle: true,
        },
        "Integração do rebanho em " + label + " · " + theme,
      );
      const press = (name: string) =>
        page.getByRole("button", { name, exact: true }).click();
      await press("Simular distribuição");
      const recria = page.getByLabel("Animais em Recria");
      await recria.fill("240");
      await recria.blur();
      assert.equal(await page.locator(".herd-total strong").innerText(), "245");
      assert.equal(
        await page.locator(".chart-total strong").innerText(),
        "245",
      );
      assert.deepEqual(await page.locator(".edit-percent").allTextContents(), [
        "1,2%",
        "98%",
        "0,4%",
        "0,4%",
      ]);
      await checkScreen(page, "simulacao-" + label + "-" + theme);
      if (label === "compacto" || label === "paisagem") {
        await page.evaluate(
          () => (document.documentElement.style.fontSize = "125%"),
        );
        await page.getByLabel("Unidade do rebanho").selectOption("Percentual");
        await recria.fill("987654");
        await recria.blur();
        await checkScreen(page, "ampliado-" + label + "-" + theme);
        await page.getByLabel("Unidade do rebanho").selectOption("Cabeças");
        await page.evaluate(() =>
          document.documentElement.style.removeProperty("font-size"),
        );
        await recria.fill("240");
      }
      await press("Diminuir Cria");
      await press("Aumentar Engorda");
      await press("Restaurar");
      assert.equal(await recria.inputValue(), "1");
      assert.equal(await page.locator(".herd-total strong").innerText(), "6");
      await press("Encerrar");
      await page.evaluate(() => scrollTo(0, 0));
      const checkNavigation = async () => {
        const nav = page.locator(".navigation:visible");
        const settings = nav.getByRole("button", { name: "Configurações" });
        if (height < 768) await settings.scrollIntoViewIfNeeded();
        assert(
          await settings.evaluate((item) => {
            const control = item.getBoundingClientRect();
            const panel = item.closest("nav")!.getBoundingClientRect();
            return control.top >= panel.top && control.bottom <= panel.bottom;
          }),
          "Configurações deve ficar visível acima do atalho de campo em " +
            label,
        );
      };
      if (width < 1024) {
        await page.getByLabel("Abrir menu").click();
        await page.getByLabel("Fechar menu").waitFor();
        const shortcut = page.getByRole("dialog").getByRole("link", {
          name: "Caderno de campo",
        });
        const bounds = await shortcut.boundingBox();
        assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= height);
        await checkScreen(page, "menu-" + label + "-" + theme, false);
        await checkNavigation();
        if (width === 390) {
          await page
            .getByRole("dialog", { name: "Menu" })
            .getByRole("button", { name: "Configurações", exact: true })
            .click();
          await checkScreen(page, "aparencia-" + theme, false);
          await page.getByLabel("Fechar configurações").click();
        }
        await page.keyboard.press("Escape");
      } else {
        await checkNavigation();
        await page.getByLabel("Recolher menu").click();
        await page.getByLabel("Expandir menu").click();
      }
    }
    await page.getByRole("button", { name: "Rebanho", exact: true }).click();
    await page.getByText("Acesso individual").waitFor();
    await checkScreen(page, "acesso-rebanho-" + theme, false);
    await page.getByRole("link", { name: "Visão geral", exact: true }).click();
  }
  // A escolha é local, permanece sem rede e deve acompanhar o sistema só no automático.
  const other = await context.newPage();
  await other.goto(manifestId);
  await checkTheme(other, "dark");
  await context.setOffline(true);
  await page.reload();
  await checkTheme(page, "dark");
  await page.getByRole("button", { name: "Simular distribuição" }).click();
  await page.getByLabel("Animais em Cria").fill("0");
  assert.equal(await page.locator(".chart-total strong").innerText(), "3");
  await page.emulateMedia({ colorScheme: "light" });
  await checkTheme(page, "dark");
  await chooseTheme(page, "Automático");
  await checkTheme(page, "light");
  assert.equal(await page.locator(".chart-total strong").innerText(), "3");
  await page.emulateMedia({ colorScheme: "dark" });
  await checkTheme(page, "dark");
  await page.reload();
  await checkTheme(page, "dark");
  assert.equal(await page.locator(".chart-total strong").innerText(), "6");
  await page.emulateMedia({ colorScheme: "light" });
  await checkTheme(page, "light");
  await other.emulateMedia({ colorScheme: "dark" });
  await checkTheme(other, "dark");
  await chooseTheme(page, "Tema claro");
  await checkTheme(other, "light");
  await other.close();
  await context.setOffline(false);
  console.log(
    "Claro padrão, escuro persistente, automático, troca entre abas e recarga offline OK.",
  );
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
      const palette = getComputedStyle(document.documentElement);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      for (const { src, sizes } of icons) {
        const img = new Image();
        img.src = src;
        await img.decode();
        if (sizes && sizes !== img.naturalWidth + "x" + img.naturalHeight)
          throw Error(src);
        const dark = src === "/marca-escura.svg";
        const ring = dark ? "--brand-on-dark" : "--moss";
        const pine = dark ? "--pine-on-dark" : "--pine";
        // Amostrar a borda interna do tronco na resolução original do SVG.
        const size = dark ? img.naturalWidth : 100;
        canvas.width = canvas.height = size;
        ctx.drawImage(img, 0, 0, size, size);
        // Ajustar a amostra do anel à margem de cada formato de instalação.
        const ringY =
          src.includes("maskable") || src.includes("apple-touch")
            ? 19
            : sizes
              ? 15
              : 9;
        const samples: [number, number, string][] = [
          [40, ringY, ring],
          [50, 32, pine],
          [50, 66, pine],
        ];
        if (dark) samples.push([45.8, 66, "--pine-edge"]);
        for (const [x, y, token] of samples) {
          const expected = Number.parseInt(
            palette.getPropertyValue(token).trim().slice(1),
            16,
          );
          const [r, g, b, alpha] = ctx.getImageData(
            (x * size) / 100,
            (y * size) / 100,
            1,
            1,
          ).data;
          if (alpha !== 255 || ((r << 16) | (g << 8) | b) !== expected)
            throw Error("Cor divergente de " + token + " em " + src);
        }
        if (
          src.startsWith("/marca") &&
          ctx.getImageData(size * 0.5, size * 0.13, 1, 1).data[3] !== 0
        )
          throw Error("Fundo da marca opaco em " + src);
        results.push(src);
      }
      return results;
    },
    [
      ...manifest.icons,
      { src: "/apple-touch-icon.png", sizes: "180x180" },
      { src: "/favicon.svg", sizes: "" },
      { src: "/marca.svg", sizes: "" },
      { src: "/marca-escura.svg", sizes: "" },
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
  await chooseTheme(page, "Tema escuro");
  await page.goto(manifestId + "icon-512.png");
  if (process.env.VDA_SCREENSHOTS === "1")
    await page.locator("img").screenshot({ path: folder + "/icone.png" });
  assert.deepEqual(errors, []);
  // O mesmo perfil deve recuperar o tema até após encerrar o processo do navegador.
  await context.close();
  context = await launch();
  const reopened = context.pages()[0];
  reopened.setDefaultTimeout(10000);
  await reopened.emulateMedia({ colorScheme: "light" });
  await reopened.goto(manifestId);
  await reopened.getByText("Dados de demonstração").waitFor();
  await checkTheme(reopened, "dark");
  console.log("Tema escuro mantido após fechar e reabrir o Chromium.");
} finally {
  await context.close();
  await site.close();
  rmSync(home, { recursive: true, force: true });
}
