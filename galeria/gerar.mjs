// Gerar depois de npm run build, a partir da raiz. Sem rotas ou plugins na PWA.
import { Buffer } from "node:buffer";
import { log } from "node:console";
import { build } from "esbuild";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { argv } from "node:process";
import { resolve } from "node:path";

const groups = argv.includes("--coletiva");
const integrated = groups || argv.includes("--integrada");
const lotes = integrated || argv.includes("--lotes");
const final = lotes || argv.includes("--final");
const reproducao = !final && argv.includes("--reproducao");
const app = final || reproducao || argv.includes("--previa");
const base = app ? "galeria/previa" : "galeria";
const pasta = groups
  ? "e091"
  : integrated
    ? "c091"
    : lotes
      ? "lotes091"
      : final
        ? "final085"
        : reproducao
          ? "reproducao085"
          : app
            ? "gravura085"
            : "085";
const out = ".npm-cache/" + pasta + "/previa";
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
const campo = app
  ? readdirSync("dist/assets").find((x) => /^Field-[\w-]+\.css$/.test(x))
  : null;
if (app && !campo)
  throw Error("Execute o build da aplicação antes de gerar a prévia.");
const css = (
  read("dist" + stylePath) +
  "\n" +
  (campo ? read("dist/assets/" + campo) : "") +
  "\n" +
  read(base + "/estilo.css") +
  (reproducao ? "\n" + read("galeria/reproducao/estilo.css") : "")
).replace(
  /url\(["']?(\/[^)"']+)["']?\)/g,
  (_, path) => "url(" + embed(path) + ")",
);
const bundle = await build({
  entryPoints: [base + "/index.tsx"],
  metafile: true,
  bundle: true,
  write: false,
  platform: "browser",
  format: "iife",
  jsx: "automatic",
  target: "es2022",
  minify: true,
  loader: { ".css": "empty" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "import.meta.env.VITE_COLETIVA": JSON.stringify(groups),
    "import.meta.env.VITE_PREVIA_INTEGRADA": JSON.stringify(integrated),
    "import.meta.env.VITE_PREVIA_LOTES": JSON.stringify(lotes),
    "import.meta.env.VITE_PREVIA_FINAL": JSON.stringify(final),
    "import.meta.env.VITE_PROVA_REPRODUCAO": JSON.stringify(reproducao),
  },
  plugins: app
    ? [
        {
          name: "amostra-do-caderno",
          setup(b) {
            b.onResolve({ filter: /^\.\/api$/ }, ({ importer }) => {
              if (importer.startsWith(resolve("src/features/field") + "/"))
                return { path: resolve("galeria/previa/dados.ts") };
            });
          },
        },
      ]
    : [
        {
          name: "icones-da-galeria",
          setup(b) {
            b.onResolve(
              { filter: /^@\/components\/(Cattle|FarmIcons)$/ },
              ({ importer }) => {
                if (
                  importer === resolve("src/features/dashboard/Dashboard.tsx")
                )
                  return { path: resolve("galeria/painel.tsx") };
                if (importer === resolve("src/features/dashboard/Agenda.tsx"))
                  return { path: resolve("galeria/agenda.ts") };
              },
            );
          },
        },
      ],
});
if (app) {
  for (const output of Object.values(bundle.metafile.outputs)) {
    for (const [path, input] of Object.entries(output.inputs)) {
      if (
        input.bytesInOutput &&
        /geometrica\.tsx|field\/api\.ts|data\/local\/vault\.ts/.test(path)
      )
        throw Error("Dependência indevida na prévia: " + path);
    }
  }
}
const js = bundle.outputFiles[0].text
  .replace(/"(\/marca(?:-escura)?\.svg)"/g, (_, path) =>
    JSON.stringify(embed(path)),
  )
  .replace(/<\/script/gi, "<\\/script");
const html = `<!doctype html><html lang="pt-BR" data-theme="light">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#121411">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>${groups ? "Prévia 09.1-E · Movimentação coletiva" : integrated ? "Prévia 09.1-D · Gestão do ciclo de vida dos lotes" : lotes ? "Prévia 09.1-A · Lotes" : final ? "Prévia 08.5" : reproducao ? "Reprodução · Prévia 08.5" : app ? "Silhuetas · Prévia 08.5" : "Iconografia de campo"} · Agropecuária Vale das Araras</title>
<link rel="icon" href="${embed("/favicon.svg")}"><style>${css}</style></head>
<body><div id="root"></div><script>${js}</script></body></html>`;
mkdirSync(out, { recursive: true });
writeFileSync(out + "/index.html", html);
if (app && !reproducao && !final)
  writeFileSync(
    out + "/galeria.html",
    html.replace("<body>", "<body data-galeria>"),
  );
log(out + "/index.html", Buffer.byteLength(html), "bytes");
