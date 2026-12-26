import session from "express-session";
import { randomBytes } from "node:crypto";
import { afterAll, expect, it, vi } from "vitest";
import { once } from "node:events";
import { createApp } from "../server/app";
import { codeDigest, login, type Gateway, type Ticket } from "../server/auth";
import { seal, unseal } from "../server/sessions";
import { verifyPermit } from "../src/data/local/vault";
import { readFileSync } from "node:fs";

const id = () => crypto.randomUUID();
const codeKey = randomBytes(32);
const origin = "http://127.0.0.1:5173";
const code = "00" + randomBytes(6).toString("hex");
const body = { code, password: id(), device_id: id() };
const identity = { user_id: id(), alias: id() + "@example.invalid" };
const p = id();
const ticket: Ticket = {
  user: identity.user_id,
  device: body.device_id,
  sid: id(),
  jwt: id(),
  assurance: "aal1",
  expires: Date.now() + 60000,
  csrf: randomBytes(32).toString("hex"),
};
const provider: Gateway = {
  allowed: vi.fn(async () => true),
  resolve: vi.fn(async (digest) =>
    digest === codeDigest(code, codeKey) ? identity : undefined,
  ),
  authenticate: vi.fn(async (_identity, input) =>
    input.password === body.password ? ticket : null,
  ),
  verify: vi.fn(async () => true),
  end: vi.fn(async () => {}),
  rpc: vi.fn(async (_t, name) => {
    if (name === "my_properties") return [{ id: p, name: "Teste" }];
    if (name === "access_scope")
      return {
        actor_id: ticket.user,
        device_id: ticket.device,
        property_id: p,
        access_revision: "1.1.1",
        owner: false,
        valid_until: Math.floor(Date.now() / 1000) + 600,
        permissions: ["animals.read", "animals.offline"],
      };
    throw Error();
  }),
};
const { privateKey, publicKey } = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign", "verify"],
);
const server = createApp({
  propertyTimeZones: { [p]: "America/Cuiaba", [id()]: "America/Manaus" },
  origin,
  cookieSecret: randomBytes(32).toString("hex"),
  codeKey,
  signingKey: privateKey,
  store: new session.MemoryStore(),
  provider,
}).listen(0, "127.0.0.1");
await once(server, "listening");
afterAll(() => {
  server.close();
});
const address = server.address();
if (!address || typeof address === "string") throw Error();
function post(
  path: string,
  data: unknown,
  headers: Record<string, string> = {},
) {
  return fetch(
    "http://127.0.0.1:" + (address as { port: number }).port + "/api/" + path,
    {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(data),
    },
  );
}

it("nega cadastro público, origens diferentes e operações sem sessão", async () => {
  expect(readFileSync("supabase/config.toml", "utf8")).toMatch(
    /^enable_signup = false$/m,
  );
  expect((await post("signup", {})).status).toBe(401);
  expect(
    (await post("session", body, { origin: "https://example.invalid" })).status,
  ).toBe(403);
  expect((await post("sync/pull", { p })).status).toBe(401);
});
it("preserva zeros, aplica limites, compara identidade e não revela se o código existe", async () => {
  expect(codeDigest(code, codeKey)).toBe(
    codeDigest(code.toUpperCase(), codeKey),
  );
  expect(codeDigest(code, codeKey)).not.toBe(
    codeDigest(code.slice(2), codeKey),
  );
  const denied = { ...provider, allowed: async () => false, resolve: vi.fn() };
  expect(await login(denied, body, "loopback", codeKey)).toBeNull();
  expect(denied.resolve).not.toHaveBeenCalled();
  expect(
    await login(
      { ...provider, authenticate: async () => ({ ...ticket, user: id() }) },
      body,
      "loopback",
      codeKey,
    ),
  ).toBeNull();
  const [unknown, wrong] = await Promise.all([
    post("session", { ...body, code: code.slice(1) }),
    post("session", { ...body, password: id() }),
  ]);
  expect(unknown.status).toBe(401);
  expect(wrong.status).toBe(401);
  expect(await unknown.text()).toBe(await wrong.text());
});
it("limita o retorno, protege o cookie, exige CSRF, segundo fator e invalida a sessão na saída", async () => {
  const response = await post("session", body);
  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const data = await response.json();
  expect(Object.keys(data).sort()).toEqual([
    "actor_id",
    "csrf",
    "device_id",
    "properties",
  ]);
  for (const secret of [ticket.jwt, identity.alias, body.password, code])
    expect(JSON.stringify(data) + cookie).not.toContain(secret);
  const headers = { cookie: cookie.split(";")[0], "x-csrf-token": data.csrf };
  expect(
    (await post("sync/handshake", { p }, { cookie: headers.cookie })).status,
  ).toBe(403);
  expect((await post("team", { p }, headers)).status).toBe(403);
  const { permit } = await (
    await post("sync/handshake", { p }, headers)
  ).json();
  expect((await verifyPermit(permit, publicKey)).scope.actor_id).toBe(
    ticket.user,
  );
  expect((await verifyPermit(permit, publicKey)).timeZone).toBe(
    "America/Cuiaba",
  );
  expect((await post("sync/handshake", { p: id() }, headers)).status).toBe(403);
  expect((await post("logout", {}, headers)).ok).toBe(true);
  expect(provider.end).toHaveBeenCalled();
  expect((await post("sync/handshake", { p }, headers)).status).toBe(401);
});
it("vincula a cifra ao identificador opaco e rejeita adulteração", () => {
  const key = randomBytes(32);
  const handle = id();
  const encrypted = seal(
    { field: ticket, cookie: new session.Cookie() },
    key,
    handle,
  );
  expect(encrypted).not.toContain(ticket.jwt);
  expect(unseal(encrypted, key, handle).field).toEqual(ticket);
  expect(() => unseal(encrypted, key, id())).toThrow();
  expect(() => unseal(encrypted, randomBytes(32), handle)).toThrow();
});
