// Gerar depois de npm run build, a partir da raiz. Sem rotas ou plugins na PWA.
import { Buffer } from "node:buffer";
import { log } from "node:console";
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const out = ".npm-cache/085/previa";
const read = (path) => readFileSync(path, "utf8");
const mime = { svg: "image/svg+xml", woff2: "font/woff2", webp: "image/webp" };
function embed(path) {
  const type = mime[path.split(".").at(-1)];
  if (!type || !/^\/(assets\/)?[\w.-]+$/.test(path))
    throw Error("Recurso inesperado: " + path);
  return (
    "data:" + type + ";base64," + readFileSync("dist" + path).toString("base64")
  );
}
const stylePath = read("dist/index.html").match(
  /href="(\/assets\/index-[\w-]+\.css)"/,
)[1];
const css = (
  read("dist" + stylePath) +
  "\n" +
  read("galeria/estilo.css")
).replace(
  /url\(["']?(\/[^)"']+)["']?\)/g,
  (_, path) => "url(" + embed(path) + ")",
);
const bundle = await build({
  entryPoints: ["galeria/index.tsx"],
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  jsx: "automatic",
  target: "es2022",
  minify: true,
  loader: { ".css": "empty" },
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "icones-da-galeria",
      setup(b) {
        b.onResolve(
          { filter: /^@\/components\/(Cattle|FarmIcons)$/ },
          ({ importer }) => {
            if (importer === resolve("src/features/dashboard/Dashboard.tsx"))
              return { path: resolve("galeria/painel.tsx") };
            if (importer === resolve("src/features/dashboard/Agenda.tsx"))
              return { path: resolve("galeria/agenda.ts") };
          },
        );
      },
    },
  ],
});
const js = bundle.outputFiles[0].text
  .replace(/"(\/marca(?:-escura)?\.svg)"/g, (_, path) =>
    JSON.stringify(embed(path)),
  )
  .replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="pt-BR" data-theme="light">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#121411">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Iconografia de campo · Agropecuária Vale das Araras</title>
<link rel="icon" href="${embed("/favicon.svg")}"><style>${css}</style></head>
<body><div id="root"></div><script>${js}</script></body></html>`;
mkdirSync(out, { recursive: true });
writeFileSync(out + "/index.html", html);
log(out + "/index.html", Buffer.byteLength(html), "bytes");
