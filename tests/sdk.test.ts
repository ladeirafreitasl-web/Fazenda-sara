import { afterEach, expect, it, vi } from "vitest";
import postgres from "postgres";
import { SignJWT } from "jose";
import { gateway } from "../server/auth";

// O SDK real chama uma fronteira HTTP simulada. Não existe projeto remoto nem chave utilizável.
const url = "http://127.0.0.1:54321";
const id = () => crypto.randomUUID();
const identity = { user_id: id(), alias: id() + "@example.invalid" };
const credentials = { device_id: id(), password: id(), code: id().slice(0, 8) };
const adapter = gateway(postgres({ path: "/dev/null" }), url, id());
const keys = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign", "verify"],
);
async function mockProvider(
  issuer: string,
  verified: boolean,
  requiresFactor: boolean,
) {
  const sid = id();
  const token = await new SignJWT({ session_id: sid, aal: "aal1" })
    .setProtectedHeader({ alg: "ES256" })
    .setSubject(identity.user_id)
    .setIssuer(issuer)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(keys.privateKey);
  const user = {
    id: identity.user_id,
    factors: requiresFactor
      ? [{ id: id(), status: "verified", factor_type: "totp" }]
      : [],
  };
  const calls: Request[] = [];
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, options: RequestInit) => {
      const req = new Request(input, options);
      calls.push(req);
      const path = new URL(req.url).pathname;
      if (path === "/auth/v1/token")
        return Response.json({
          user,
          access_token: token,
          token_type: "bearer",
          refresh_token: id(),
          expires_in: 600,
        });
      if (path === "/auth/v1/user")
        return verified
          ? Response.json(user)
          : Response.json({ message: "denied" }, { status: 401 });
      if (path === "/rest/v1/rpc/my_properties") return Response.json([]);
      if (path === "/auth/v1/logout")
        return new Response(null, { status: 204 });
      throw Error("Rota inesperada");
    },
  );
  return { calls, token, sid };
}
afterEach(() => vi.unstubAllGlobals());
it("o SDK usa senha e alias no Auth e propaga apenas o token do usuário ao PostgREST", async () => {
  const { calls, token, sid } = await mockProvider(
    url + "/auth/v1",
    true,
    false,
  );
  const ticket = await adapter.authenticate(identity, credentials);
  if (!ticket) throw Error("Ticket ausente");
  expect(ticket.sid).toBe(sid);
  expect(await calls[0].json()).toMatchObject({
    email: identity.alias,
    password: credentials.password,
  });
  expect(new URL(calls[0].url).searchParams.get("grant_type")).toBe("password");
  expect(await adapter.verify(ticket)).toBe(true);
  await adapter.rpc(ticket, "my_properties", {});
  const rpc = calls.find((r) => r.url.endsWith("/rpc/my_properties"));
  expect(rpc?.headers.get("authorization")).toBe("Bearer " + token);
  expect(rpc?.headers.get("content-profile")).toBe("api");
  await adapter.end(ticket);
  expect(calls.at(-1)?.headers.get("authorization")).toBe("Bearer " + token);
});
it("falha fechada com usuário recusado pelo Auth, emissor divergente ou falta do segundo fator", async () => {
  await mockProvider(url + "/auth/v1", false, false);
  expect(await adapter.authenticate(identity, credentials)).toBeNull();
  await mockProvider(url, true, false);
  expect(await adapter.authenticate(identity, credentials)).toBeNull();
  await mockProvider(url + "/auth/v1", true, true);
  expect(await adapter.authenticate(identity, credentials)).toBeNull();
});
