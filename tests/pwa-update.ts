import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";
import type { Page } from "playwright-core";
import assert from "node:assert/strict";

const approvedD = process.env.VDA_UPDATE === "09.1-E";
const approvedC = approvedD || process.env.VDA_UPDATE === "09.1-D";
const previousC = process.env.VDA_UPDATE === "09.1-C" || approvedC;
// A exportação é só do cliente. Ambas as versões usam a mesma chave pública efêmera.
export async function buildPrevious(define: Record<string, string>) {
  const root = mkdtempSync(resolve(".npm-cache/visual-base-"));
  const outDir = resolve(".npm-cache/visual-08-dist");
  try {
    const snapshot = execFileSync(
      "git",
      [
        "archive",
        approvedD
          ? "ab208afd9577d2f430e1b96677c7ba9f97d19600"
          : approvedC
            ? "b053b0a270b71ec18f8563f05061280e485b1949"
            : previousC
              ? "f51c66825fa8008721105463771cde843c1aaf69"
              : "50da48bdeff149901f55787d755e962e5924ac28",
        "public",
        "src",
        ":(exclude)src/*.test.*",
        "index.html",
        "tsconfig.json",
        "package.json",
        "vite.config.ts",
      ],
      { maxBuffer: 10 * 1024 * 1024 },
    );
    execFileSync("tar", ["-xf", "-", "-C", root], { input: snapshot });
    await build({ root, logLevel: "error", define, build: { outDir } });
    return outDir;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// A nova versão só assume o controle após fechar a aba antiga. Não apagar dados do navegador.
export async function updateOfflineClient(old: Page) {
  const context = old.context();
  const url = old.url();
  const theme = 'meta[name="theme-color"]';
  assert.equal(
    await old.locator(theme).getAttribute("content"),
    previousC ? "#121411" : "#173f5f",
  );
  await old
    .getByText(
      approvedD ? "9 pendências" : previousC ? "8 pendências" : "7 pendências",
      { exact: true },
    )
    .waitFor();
  await context.setOffline(false);
  // Observar a ativação em outra aba vazia. Navegar cedo demais manteria a versão antiga em uso.
  const next = await context.newPage();
  const cdp = await context.newCDPSession(next);
  let version: string | undefined;
  let activated = false;
  cdp.on("ServiceWorker.workerVersionUpdated", ({ versions }) => {
    for (const worker of versions) {
      if (worker.status === "installing") version = worker.versionId;
      if (worker.status === "activated" && worker.versionId === version)
        activated = true;
    }
  });
  await cdp.send("ServiceWorker.enable");
  await old.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    await registration.update();
    const worker = registration.installing ?? registration.waiting;
    if (!worker) throw Error("Atualização não encontrada");
    if (worker.state !== "installed")
      await new Promise<void>((resolve, reject) => {
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed") resolve();
          if (worker.state === "redundant")
            reject(Error("Falha ao instalar recursos"));
        });
      });
  });
  await old.close();
  for (let attempts = 0; !activated && attempts < 100; attempts++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  assert(activated, "O novo service worker não foi ativado");
  await cdp.detach();
  await context.setOffline(true);
  await next.goto(url);
  await next.reload();
  assert.equal(await next.locator(theme).getAttribute("content"), "#121411");
  await next
    .locator('img[src="/marca-escura.svg"]')
    .evaluate((i) => (i as HTMLImageElement).decode());
  const paths = await next.evaluate(async () => {
    const resources = await Promise.all(
      (await caches.keys()).map(async (k) => (await caches.open(k)).keys()),
    );
    return resources.flat().map((r) => new URL(r.url).pathname);
  });
  assert(paths.includes("/icon-maskable-512.png"));
  assert(paths.includes("/matriz-e-cria.webp"));
  assert(
    !paths.some(
      (p) =>
        p.startsWith("/api/") ||
        (p.endsWith(".webp") && p !== "/matriz-e-cria.webp") ||
        p === "/campo.svg",
    ),
  );
  return next;
}
