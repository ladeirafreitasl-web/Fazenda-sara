import { chromium, type Page } from "playwright-core";
import { build, preview } from "vite";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

type Login = { device_id: string; code: string; password: string };
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).click();
const fill = (p: Page, name: string, value: string) =>
  p.locator("input:visible[name=" + name + "]").fill(value);
async function choose(p: Page) {
  await p.getByRole("combobox", { name: "Animal", exact: true }).click();
  await p.getByRole("option").first().click();
}
const tab = (p: Page, name: string) =>
  p.locator(".field-nav button").filter({ hasText: name }).click();

async function sync(p: Page) {
  await p.getByRole("button", { name: /Central de sincronização/ }).click();
  const panel = p.getByRole("dialog", { name: "Central de sincronização" });
  const end = p.waitForResponse("**/api/sync/animals-v4");
  await click(p, "Sincronizar");
  assert.equal((await end).status(), 200);
  await panel.getByText(/Sincronização (confirmada|com conflitos)/).waitFor();
  return panel;
}

async function collectiveRace(a: Page, b: Page) {
  const send = async (p: Page) => {
    await sync(p);
    await click(p, "Fechar central");
  };
  const propose = async (p: Page, from: string, to: string) => {
    await tab(p, "Movimentações");
    await click(p, "Movimentação coletiva");
    const work = p.locator(".group-work");
    await work
      .locator(".group-source select")
      .selectOption({ label: from + " · 2 animais" });
    await work
      .getByRole("button", { name: /Selecionar (todos|lote inteiro) \(2\)/ })
      .click();
    await click(p, "Continuar");
    await work
      .getByRole("combobox", { name: "Destino" })
      .selectOption({ label: to });
    await work.getByLabel("Motivo").fill("Manejo da equipe");
    await work.getByLabel(/Observações/).fill("Dupla conferência no curral");
    await click(p, "Conferir movimentação");
    await work.getByRole("checkbox").check();
    await click(p, "Confirmar movimentação");
    await p
      .locator(".group-journal:visible")
      .getByText("Pendente", { exact: true })
      .waitFor();
  };
  const resolve = async () => {
    const panel = await sync(a);
    await panel.locator(".issue-toggle").first().click();
    assert.equal(
      await panel
        .locator(".compare-row")
        .filter({ hasText: /T-10[12]/ })
        .count(),
      2,
    );
    await fill(a, "note", "Mantida composição confirmada");
    await click(a, "Manter versão do servidor");
    await panel.getByText(/Decisão registrada/).waitFor();
    await click(a, "Fechar central");
    await send(b);
  };
  await tab(a, "Lotes");
  for (const [code, name] of [
    ["G1", "Mata"],
    ["G2", "Serra"],
  ]) {
    await fill(a, "code", code);
    await fill(a, "name", name);
    await click(a, "Criar lote");
    await a.locator(".lot-row").filter({ hasText: name }).waitFor();
    if (
      code === "G1" &&
      !(await a.locator(".lot-create input[name=code]").isVisible())
    )
      await a.locator(".lot-create summary").click();
  }
  await send(a);
  await send(b);
  await Promise.all(
    [a, b].map(async (p) => {
      await p.context().setOffline(true);
      await propose(p, "Sem lote", "G1 · Mata");
      await p.context().setOffline(false);
    }),
  );
  // O banco recebe o grupo. A resposta só se perde depois da gravação.
  let saved: unknown;
  await a.route(
    "**/api/sync/push",
    async (r) => {
      saved = await (await r.fetch()).json();
      await r.abort("connectionreset");
    },
    { times: 1 },
  );
  await a.getByRole("button", { name: /Central de sincronização/ }).click();
  await click(a, "Sincronizar");
  await a
    .getByRole("dialog")
    .getByText(/Falha temporária de conexão/)
    .first()
    .waitFor();
  await click(a, "Fechar central");
  const repeated = a.waitForResponse("**/api/sync/push");
  await send(a);
  assert.deepEqual(await (await repeated).json(), saved);
  const staff = await sync(b);
  await staff.locator(".issue-toggle").first().click();
  assert.equal(await b.locator("input[name=note]").count(), 0);
  await click(b, "Fechar central");
  await resolve();
  await b.context().setOffline(true);
  await propose(b, "G1 · Mata", "G2 · Serra");
  await tab(a, "Lotes");
  await a.locator(".lot-row:visible").filter({ hasText: "Serra" }).click();
  await click(a, "Encerrar lote");
  await a.locator(".lot-change textarea").fill("Ciclo concluído");
  await a.locator(".lot-change input[type=checkbox]").check();
  await click(a, "Confirmar encerramento");
  await a.locator(".lot-pending").waitFor();
  await send(a);
  await b.context().setOffline(false);
  await send(b);
  await b
    .locator(".group-journal:visible")
    .getByText("Conflito", { exact: true })
    .waitFor();
  await resolve();
  console.log(
    "Coletiva · dois usuários offline, resposta perdida, recibo repetido, disputa de origem e encerramento remoto do destino. Duas decisões exclusivas da proprietária.",
  );
}

async function lotRace(a: Page, b: Page) {
  const send = async (p: Page) => {
    const panel = await sync(p);
    await click(p, "Fechar central");
    return panel;
  };
  const open = async (p: Page) => {
    await tab(p, "Lotes");
    await p.locator("button.lot-row:visible").first().click();
  };
  const decide = async (proposal: RegExp) => {
    const panel = await sync(a);
    await panel.locator(".issue-toggle").first().click();
    await panel
      .locator(".compare-row")
      .filter({ hasText: proposal })
      .first()
      .waitFor();
    await fill(a, "note", "Conferi a versão com a equipe.");
    await click(a, "Manter versão do servidor");
    await panel.getByText(/Decisão registrada/).waitFor();
    await click(a, "Fechar central");
  };
  await tab(a, "Lotes");
  await fill(a, "code", "C01");
  await fill(a, "name", "Cedro");
  await click(a, "Criar lote");
  await a.locator("button.lot-row").filter({ hasText: "Pendente" }).waitFor();
  await send(a);
  await send(b);
  await Promise.all(
    [a, b].map(async (p, i) => {
      await open(p);
      await p.context().setOffline(true);
      if (i)
        assert.equal(
          await p.getByRole("button", { name: "Encerrar lote" }).count(),
          0,
        );
      await click(p, "Editar lote");
      await fill(p, "purpose", i ? "Seleção" : "Recria");
      await click(p, "Salvar alterações");
      await p.locator(".lot-pending").getByText("Edição pendente").waitFor();
      await p.context().setOffline(false);
    }),
  );
  await send(a);
  const panel = await sync(b);
  await panel.locator(".issue-toggle").first().click();
  assert.equal(await b.locator("input[name=note]").count(), 0);
  await click(b, "Fechar central");
  await decide(/Seleção/);
  await send(b);
  await b.locator(".lot-meta").getByText("Recria").waitFor();
  console.log(
    "Lotes · edição offline concorrente. A proprietária resolveu a proposta da equipe online.",
  );
  await a.context().setOffline(true);
  await click(a, "Encerrar lote");
  await a
    .locator(".lot-change textarea")
    .fill("Encerrar antes de nova entrada");
  await a.locator(".lot-change input[type=checkbox]").check();
  await click(a, "Confirmar encerramento");
  await a.getByText("Encerramento pendente").waitFor();
  const move = async (reason: string) => {
    await tab(b, "Animais");
    await b.locator("button.herd-row:visible").first().click();
    await b
      .locator(".sections button")
      .filter({ hasText: "Movimentações" })
      .click();
    await fill(b, "reason", reason);
    await click(b, "Registrar movimentação");
    await b.getByText(/Alterações pendentes neste aparelho/).waitFor();
    await send(b);
  };
  await move("Entrada da equipe");
  await a.context().setOffline(false);
  await send(a);
  await decide(/Encerrar antes/);
  await click(a, "Encerrar lote");
  await a.getByText(/Há 1 animal vinculado/).waitFor();
  assert.equal(await a.locator(".lot-change").count(), 0);
  await click(a, "Voltar à visão geral");
  await move("Saída explícita da equipe");
  await send(a);
  for (const [title, action] of [
    ["Encerrar lote", "encerramento"],
    ["Reativar lote", "reativação"],
  ]) {
    await click(a, title);
    await a.locator(".lot-change textarea").fill("Conferência de " + action);
    await a.locator(".lot-change input[type=checkbox]").check();
    await click(a, "Confirmar " + action);
    await a.locator(".lot-pending").waitFor();
    await send(a);
  }
  await a.locator(".lot-meta").getByText("Ativo", { exact: true }).waitFor();
  await a.getByText(/Nenhum animal confirmado/).waitFor();
  await click(a, "Histórico");
  assert.equal(await a.locator(".lot-event").count(), 4);
  assert.equal(await a.locator(".lot-stay").count(), 1);
  await a
    .getByText(/Saída ·/)
    .first()
    .waitFor();
  console.log(
    "Lotes · entrada remota impediu fechamento pendente. Saída explícita, encerramento, reativação e passagem histórica conferidos.",
  );
}

export async function testPair(
  publicKey: CryptoKey,
  owner: Login,
  employee: Login,
  revoke: () => Promise<void>,
) {
  const key = await crypto.subtle.exportKey("jwk", publicKey);
  const outDir = ".npm-cache/pair-pwa";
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
  });
  const errors: string[] = [];
  async function enter(login: Login) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 930 },
      locale: "pt-BR",
    });
    ctx.setDefaultTimeout(8000);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.name));
    p.on("response", (res) => {
      if (res.url().includes("/api/") && res.status() >= 400)
        console.error(new URL(res.url()).pathname, res.status());
    });
    await p.addInitScript(
      (device) => localStorage.setItem("vda-field-device", device),
      login.device_id,
    );
    await p.goto("http://127.0.0.1:4396/");
    await click(p, "Rebanho");
    await fill(p, "code", login.code);
    await fill(p, "password", login.password);
    await click(p, "Entrar");
    await fill(p, "phrase", randomUUID());
    await click(p, "Abrir e sincronizar");
    await p.getByRole("heading", { name: "Visão geral do rebanho" }).waitFor();
    return p;
  }
  try {
    const a = await enter(owner);
    await tab(a, "Animais");
    await click(a, "Novo animal");
    await fill(a, "tag", "T-101");
    await a.selectOption("select[name=sex]:visible", "F");
    await fill(a, "breed", "Nelore");
    await fill(a, "category", "Novilha");
    await a.selectOption("select[name=phase]:visible", "Recria");
    await fill(a, "origin", "Entrada de teste");
    await click(a, "Cadastrar no aparelho");
    await a.getByText("Animal salvo no aparelho.").first().waitFor();
    await sync(a);
    await click(a, "Fechar central");
    if (process.env.VDA_PAIR === "groups") {
      await click(a, "Novo animal");
      await fill(a, "tag", "T-102");
      await a.selectOption("select[name=sex]:visible", "M");
      await fill(a, "breed", "Nelore");
      await fill(a, "category", "Garrote");
      await a.selectOption("select[name=phase]:visible", "Recria");
      await fill(a, "origin", "Entrada de teste");
      await click(a, "Cadastrar no aparelho");
      await a.getByText("Animal salvo no aparelho.").first().waitFor();
      await sync(a);
      await click(a, "Fechar central");
    }
    const b = await enter(employee);
    if (process.env.VDA_PAIR === "groups") {
      await collectiveRace(a, b);
      assert.deepEqual(errors, []);
      return;
    }
    if (process.env.VDA_PAIR === "lots") {
      await lotRace(a, b);
      assert.deepEqual(errors, []);
      return;
    }
    await Promise.all(
      [a, b].map(async (p, i) => {
        await p.context().setOffline(true);
        await tab(p, "Pesagens");
        await choose(p);
        await fill(p, "kg", i ? "311,50" : "306,125");
        await click(p, "Registrar no aparelho");
        await p.getByText("Pesagem salva no aparelho.").first().waitFor();
      }),
    );
    await Promise.all([a, b].map((p) => p.context().setOffline(false)));
    const results = [a, b].map(
      async (p) =>
        (await (await p.waitForResponse("**/api/sync/push")).json()).status,
    );
    const pair = await Promise.all([sync(a), sync(b)]);
    assert.deepEqual((await Promise.all(results)).sort(), [
      "applied",
      "conflict",
    ]);
    if (await pair[1].locator(".issue-toggle").count()) {
      await pair[1].locator(".issue-toggle").first().click();
      assert.equal(await b.locator("input[name=note]").count(), 0);
    }
    await click(a, "Fechar central");
    const panel = await sync(a);
    await panel.locator(".issue-toggle").first().click();
    await fill(a, "note", "Conferido com a equipe");
    await click(a, "Manter versão do servidor");
    await panel.getByText(/Decisão registrada/).waitFor();
    await click(b, "Fechar central");
    const after = await sync(b);
    assert.equal(await after.locator(".issue-toggle").count(), 0);
    await click(b, "Fechar central");
    await click(a, "Fechar central");
    for (const change of ["identificação", "cadastro"]) {
      await Promise.all(
        [a, b].map(async (p, i) => {
          await p.context().setOffline(true);
          await tab(p, "Animais");
          await p.locator("button.herd-row:visible").first().click();
          if (change === "identificação") {
            await click(p, "Identificações");
            await click(p, "Alterar Brinco T-101");
            await fill(p, "value", i ? "T-102" : "T-103");
            await click(p, "Confirmar substituição");
            await p
              .getByRole("heading", {
                name: i ? "Brinco T-102" : "Brinco T-103",
              })
              .waitFor();
          } else {
            await click(p, "Editar ficha");
            await fill(p, "breed", i ? "Angus" : "Cruzada");
            await p.selectOption(
              "select[name=date_precision]",
              i ? "approximate" : "exact",
            );
            if (i) {
              await fill(p, "approx_age_months", "18");
              await fill(p, "age_reference_on", "2026-01-10");
            } else await fill(p, "born", "2024-07-10");
            await click(p, "Salvar alterações");
            await p.getByRole("heading", { name: /Brinco T-10[23]/ }).waitFor();
          }
          await p.getByText(/Alterações pendentes neste aparelho/).waitFor();
          await p.context().setOffline(false);
        }),
      );
      const receipts = [a, b].map(
        async (p) =>
          (await (await p.waitForResponse("**/api/sync/push")).json()).status,
      );
      await Promise.all([sync(a), sync(b)]);
      assert.deepEqual((await Promise.all(receipts)).sort(), [
        "applied",
        "conflict",
      ]);
      await click(a, "Fechar central");
      const review = await sync(a);
      await review.locator(".issue-toggle").first().click();
      if (change === "cadastro") {
        const compared = await review.locator(".compare-row").allInnerTexts();
        assert.match(compared.join(" "), /18 meses em 10\/01\/2026/);
        assert.match(compared.join(" "), /10\/07\/2024 · data exata/);
      }
      await fill(a, "note", "Conferência de " + change);
      await click(a, "Manter versão do servidor");
      await review.getByText(/Decisão registrada/).waitFor();
      await click(a, "Fechar central");
      await click(b, "Fechar central");
      const refreshed = await sync(b);
      assert.equal(await refreshed.locator(".issue-toggle").count(), 0);
      await click(b, "Fechar central");
      assert.equal(
        await a.locator(".field-hero:visible").innerText(),
        await b.locator(".field-hero:visible").innerText(),
      );
      if (change === "cadastro") {
        const facts = await a.locator(".profile .facts:visible").innerText();
        assert.match(facts, /data exata|18 meses em/);
        const restricted = await b
          .locator(".profile .facts:visible")
          .innerText();
        assert.match(restricted, /Lote atual\nSem acesso/);
        assert.match(facts, /Lote atual\nSem lote/);
        assert.equal(facts.replace("Sem lote", "Sem acesso"), restricted);
      }
      console.log(
        "Convergência após disputa de " +
          change +
          " · um aplicado, um conflito e uma decisão.",
      );
    }
    await tab(b, "Pesagens");
    await b.context().setOffline(true);
    await choose(b);
    await fill(b, "kg", "321");
    await click(b, "Registrar no aparelho");
    await b.getByText("Pesagem salva no aparelho.").first().waitFor();
    await b.getByRole("link", { name: "Visão geral", exact: true }).click();
    await b.locator(".herd-total").waitFor();
    assert.equal(await b.locator(".herd-total strong").innerText(), "1");
    assert.equal(
      await b.locator(".dashboard .simulation, .dashboard .task-list").count(),
      0,
    );
    await b.locator(".metric").getByText("Sem acesso").waitFor();
    await b
      .locator(".dashboard")
      .getByText(/Revisão confirmada/)
      .waitFor();
    assert.equal(await b.locator(".field-nav:visible").count(), 0);
    await revoke();
    await b.context().setOffline(false);
    await b.getByRole("button", { name: /Central de sincronização/ }).click();
    const refused = b.waitForResponse("**/api/sync/push");
    await click(b, "Sincronizar");
    assert.equal((await refused).status(), 403);
    await b.getByText(/Acesso bloqueado por segurança/).waitFor();
    assert.equal(await b.locator(".field-nav:visible").count(), 0);
    console.log(
      "Acesso revogado com pesagem pendente · HTTP 403, cofre bloqueado.",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Dois contextos Chromium · acessos independentes, pesagens concorrentes, decisão online e nova consulta.",
    );
  } catch (e) {
    for (const ctx of browser.contexts())
      for (const p of ctx.pages())
        console.log(
          "Situação",
          await p.locator("[role=status]:visible").allTextContents(),
        );
    throw e;
  } finally {
    await browser.close();
    await site.close();
  }
}
