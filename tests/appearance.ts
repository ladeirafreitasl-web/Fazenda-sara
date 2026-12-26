import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import type { Page } from "playwright-core";

export const folder = "docs/capturas-08.4-identidade";

export async function chooseTheme(
  page: Page,
  name: "Tema claro" | "Tema escuro" | "Automático",
) {
  await page
    .getByRole("button", { name: "Configurações de aparência" })
    .click();
  await page.getByRole("radio", { name, exact: true }).check();
  await page.getByLabel("Fechar configurações").click();
}

export async function checkTheme(page: Page, theme: "light" | "dark") {
  await page.locator(`html[data-theme="${theme}"]`).waitFor();
  assert.equal(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).colorScheme,
    ),
    theme,
  );
}

// Cores efetivamente renderizadas em fundos sólidos. Inclui color-mix e variáveis CSS.
export async function checkScreen(page: Page, name: string, fullPage = true) {
  await page.mouse.move(1, 1);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, (i) => i.decode()));
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
        .map((a) => a.finished.catch(() => {})),
    );
  });
  const checks = await page.evaluate(() => {
    const ctx = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    const pairs = new Map<string, number>();
    const issues: string[] = [];
    const colors = {
      contrast(bg: string, color: string) {
        const [low, high] = [bg, color]
          .map((css) => {
            ctx.fillStyle = css;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data)
              .map((x) => x / 255)
              .map((x) =>
                x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4,
              );
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          })
          .sort((a, b) => a - b);
        return (high + 0.05) / (low + 0.05);
      },
      surfaceColor(el: Element) {
        let parent = el;
        while (
          getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)" &&
          parent.parentElement
        )
          parent = parent.parentElement;
        return getComputedStyle(parent).backgroundColor;
      },
    };
    for (const mark of document.querySelectorAll<HTMLImageElement>(
      ".brand img, .header-mark",
    )) {
      if (!mark.offsetWidth) continue;
      const style = getComputedStyle(mark);
      // No HTML autocontido, o SVG da marca vem incorporado, sem nome de arquivo.
      const source = style.content.match(/^url\("([^"]+)"\)$/)?.[1] ?? mark.src;
      const embedded =
        source.startsWith("data:image/svg+xml;base64,") &&
        atob(source.split(",")[1])
          .toLowerCase()
          .includes(
            'fill="' +
              style.getPropertyValue("--brand-on-dark").trim().toLowerCase() +
              '"',
          );
      const inverse =
        embedded ||
        mark.src.endsWith("/marca-escura.svg") ||
        style.content.includes("marca-escura.svg");
      const ring = style
        .getPropertyValue(inverse ? "--brand-on-dark" : "--moss")
        .trim();
      // Em fundo escuro, a máscara mantém o musgo anterior junto ao contorno.
      const pineEdge = style
        .getPropertyValue(inverse ? "--pine-edge" : "--pine")
        .trim();
      const surface = colors.surfaceColor(mark);
      if (
        colors.contrast(surface, ring) < 3 ||
        colors.contrast(surface, pineEdge) < 3
      )
        issues.push("contraste insuficiente no anel ou no pinheiro");
    }
    // Há cortes dentro da margem mesmo quando a página não tem rolagem.
    for (const card of document.querySelectorAll(".composition")) {
      if (card.closest("[hidden]")) continue;
      const bounds = card.getBoundingClientRect();
      const inset = parseFloat(getComputedStyle(card).paddingInlineEnd);
      for (const el of card.querySelectorAll(
        ".unit-selector select, .phase-values strong, .phase-track, .phase-counter, .phase-counter input",
      )) {
        const box = el.getBoundingClientRect();
        if (
          box.left < bounds.left + inset ||
          box.right > bounds.right - inset ||
          el.scrollWidth > el.clientWidth + 1
        )
          issues.push(
            "corte no cartão de fases em " + (el.className || el.tagName),
          );
      }
    }
    // A cor de cada fase precisa se destacar tanto no cartão quanto na barra.
    for (const bar of document.querySelectorAll(".phase-track span")) {
      const color = getComputedStyle(bar).backgroundColor;
      const card = bar.closest(".herd-distribution")!;
      for (const surface of [bar.parentElement!, card]) {
        const ratio = colors.contrast(colors.surfaceColor(surface), color);
        if (ratio < 3)
          issues.push("contraste da fase " + color + " " + ratio.toFixed(2));
      }
    }
    // Mantém a separação de 1,65:1 entre os verdes e entre Recria e o neutro.
    // O quarto preenchimento precisa ter textura contrastante nas três marcas.
    for (const key of document.querySelectorAll(".chart-key")) {
      const fills = Array.from(
        key.querySelectorAll(".phase-track span"),
        (bar) => ({
          name: bar.closest("li")!.dataset.phase,
          color: getComputedStyle(bar).backgroundColor,
        }),
      );
      const greens = fills.filter(({ name }) => name !== "Sem informação");
      for (const [i, fill] of greens.entries()) {
        for (const other of greens.slice(i + 1)) {
          if (colors.contrast(fill.color, other.color) < 1.65)
            issues.push(
              "tons de fases muito próximos " + fill.name + " e " + other.name,
            );
        }
      }
      const missing = key.querySelector('[data-phase="Sem informação"]');
      if (!missing) continue;
      const chart = key.closest(".herd-distribution")!;
      const bar = getComputedStyle(missing.querySelector(".phase-track span")!);
      const dot = getComputedStyle(
        missing.querySelector(".phase-name")!,
        "::before",
      );
      const arc = chart.querySelector('circle[data-phase="Sem informação"]');
      const pattern = chart.querySelector("pattern");
      const ink = bar.backgroundColor;
      const recria = greens.find(({ name }) => name === "Recria");
      if (recria && colors.contrast(ink, recria.color) < 1.65)
        issues.push("contraste entre Recria e Sem informação");
      if (
        !bar.backgroundImage.includes("repeating-linear-gradient") ||
        dot.backgroundImage !== bar.backgroundImage ||
        dot.backgroundColor !== ink
      )
        issues.push("hachura ausente na legenda ou na barra");
      if (arc) {
        const rects = pattern?.querySelectorAll("rect");
        if (
          !pattern ||
          arc.getAttribute("stroke") !== `url(#${pattern.id})` ||
          rects?.length !== 2 ||
          getComputedStyle(rects[0]).fill !== ink ||
          colors.contrast(ink, getComputedStyle(rects[1]).fill) < 3 ||
          !bar.backgroundImage.includes(getComputedStyle(rects[1]).fill)
        )
          issues.push("hachura ausente ou sem contraste na rosca");
      }
    }
    for (const chart of document.querySelectorAll(".phase-chart svg")) {
      if (chart.closest("[hidden]")) continue;
      const { width, height } = chart.getBoundingClientRect();
      if (width < 140 || Math.abs(width - height) > 1)
        issues.push("rosca fora de escala " + width + "×" + height);
    }
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (
        !el.offsetWidth ||
        !el.offsetHeight ||
        el.closest('[aria-hidden="true"],:disabled,.sr-only')
      )
        continue;
      if (
        el.matches(
          "button,select,input:not([type=checkbox]),.task-list label,.nav-link,.field-shortcut,.module-action",
        ) &&
        (el.offsetHeight < 44 || el.offsetWidth < 44)
      )
        issues.push(
          "toque " +
            el.tagName +
            "." +
            el.className +
            " " +
            el.offsetWidth +
            "×" +
            el.offsetHeight,
        );
      if (
        !Array.from(el.childNodes).some(
          (node) => node.nodeType === 3 && node.textContent?.trim(),
        ) &&
        !el.matches("input,select")
      )
        continue;
      const bg = colors.surfaceColor(el);
      const color = getComputedStyle(el).color;
      const pair = color + "/" + bg;
      if (pairs.has(pair)) continue;
      const ratio = colors.contrast(bg, color);
      pairs.set(pair, ratio);
      if (ratio < 4.5)
        issues.push(
          "contraste " +
            el.tagName +
            "." +
            el.className +
            " " +
            pair +
            " " +
            ratio.toFixed(2),
        );
    }
    if (document.documentElement.scrollWidth > innerWidth)
      issues.push("largura excedida");
    return { issues, min: Math.min(...pairs.values()), pairs: pairs.size };
  });
  assert.deepEqual(checks.issues, [], name + " · " + checks.issues.join(", "));
  assert(checks.pairs > 0);
  console.log(
    name +
      " · " +
      checks.pairs +
      " pares de texto · contraste mínimo " +
      checks.min.toFixed(2) +
      ":1",
  );
  if (process.env.VDA_SCREENSHOTS === "1" && process.env.VDA_UPDATE !== "1") {
    mkdirSync(folder, { recursive: true });
    await page.screenshot({
      path: folder + "/" + name + ".png",
      fullPage,
      animations: "disabled",
    });
  }
}
