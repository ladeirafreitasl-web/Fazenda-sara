// Exportação local. A matriz transparente também é a variante para fundos claros.
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const source = await readFile("public/marca.svg", "utf8");
const tokens = await readFile("src/index.css", "utf8");
const paper = tokens.match(/--color-background: (#[0-9a-f]{6});/i)[1];
const disk = (r) =>
  source.replace(
    /<svg [^>]*>/,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="` +
      [626 - r, 629 - r, 2 * r, 2 * r].join(" ") +
      `" width="${2 * r}" height="${2 * r}"><circle cx="626" cy="629" r="${r}" fill="${paper}"/>`,
  );
// O pinheiro tem preenchimento próprio e herda os contornos da marca.
const ring = tokens.match(/--brand-on-dark: (#[0-9a-f]{6});/i)[1];
const pine = tokens.match(/--pine-on-dark: (#[0-9a-f]{6});/i)[1];
const edge = tokens.match(/--pine-edge: (#[0-9a-f]{6});/i)[1];
// A máscara escurece só o interior. Preserva a faixa externa de musgo
// em contato com o fundo escuro e o traçado original, sem ampliar a silhueta.
const onDark = source
  .replace(/<g fill="#[0-9a-f]{6}"/i, `<g fill="${ring}"`)
  .replace(
    /<g id="pinheiro" fill="#[0-9a-f]{6}">([\s\S]*?)<\/g>/i,
    `<g fill="${edge}">
      <g id="pinheiro">$1</g>
    </g>
    <mask id="interior">
      <use href="#pinheiro" fill="white" stroke="black" stroke-width="24"/>
    </mask>
    <use href="#pinheiro" fill="${pine}" stroke="none" mask="url(#interior)"/>`,
  );
await writeFile("public/marca-escura.svg", onDark);
await writeFile("public/favicon.svg", disk(508));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium",
});
try {
  const page = await browser.newPage();
  for (const [name, size, scale] of [
    ["apple-touch-icon", 180, 0.76],
    ["icon-192", 192, 0.84],
    ["icon-512", 512, 0.84],
    ["icon-maskable-512", 512, 0.76],
  ]) {
    const png = await page.evaluate(
      async ({ source, size, scale, paper }) => {
        const mark = new Image();
        mark.src = "data:image/svg+xml," + encodeURIComponent(source);
        await mark.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = paper;
        ctx.fillRect(0, 0, size, size);
        const offset = (size * (1 - scale)) / 2;
        ctx.drawImage(mark, offset, offset, size * scale, size * scale);
        return canvas.toDataURL().split(",")[1];
      },
      { source, size, scale, paper },
    );
    await writeFile(`public/${name}.png`, Buffer.from(png, "base64"));
  }
} finally {
  await browser.close();
}
