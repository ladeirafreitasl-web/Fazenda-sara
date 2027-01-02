import { farmSchema, saveFarmSchema } from "../src/domain/farm";
import express, { type Request, type ErrorRequestHandler } from "express";
import session from "express-session";
import { setTimeout as pause } from "node:timers/promises";
import { Failure, login, signPermit, type Gateway } from "./auth";
import {
  commandSchema,
  fileSchema,
  keepSchema,
  reviewSchema,
  scopeSchema,
  teamSchema,
  sessionSchema,
  snapshotSchema,
  propertySchema,
  updateSchema,
  pullSchema,
  receiptSchema,
  canStore,
} from "../src/domain/field";

interface Settings {
  origin: string;
  cookieSecret: string;
  codeKey: Buffer;
  signingKey: CryptoKey;
  store: session.Store;
  provider: Gateway;
  propertyTimeZones?: Readonly<Record<string, string>>;
}

function changeSession(
  req: Request,
  method: "save" | "regenerate" | "destroy",
) {
  return new Promise<void>((resolve, reject) =>
    req.session[method]((error) => (error ? reject(error) : resolve())),
  );
}
export function createApp({
  origin,
  cookieSecret,
  codeKey,
  signingKey,
  store,
  provider,
  propertyTimeZones,
}: Settings) {
  const app = express();
  const secure = origin.startsWith("https://");
  const name = secure ? "__Host-vda" : "vda";
  app.disable("x-powered-by");
  app.get("/api/health", (_req, res) => {
    res.set("Cache-Control", "no-store").json({ ok: true });
  });
  app.use((req, res, next) => {
    res.set({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (
      req.method !== "POST" ||
      req.get("origin") !== origin ||
      !req.is("application/json")
    )
      throw new Failure(403);
    next();
  });
  app.use("/api/farm/update", express.json({ limit: "96kb", inflate: false }));
  app.use("/api/sync/push", express.json({ limit: "512kb", inflate: false }));
  app.use(express.json({ limit: "8kb", inflate: false }));
  app.use(
    session({
      store,
      secret: cookieSecret,
      name,
      saveUninitialized: false,
      resave: false,
      cookie: { sameSite: "strict", httpOnly: true, secure, path: "/" },
    }),
  );
  app.post("/api/session", async (req, res) => {
    const [ticket] = await Promise.all([
      login(provider, req.body, req.ip ?? "unknown", codeKey),
      pause(500),
    ]);
    if (!ticket) throw new Failure(401);
    await changeSession(req, "regenerate");
    req.session.cookie.expires = new Date(ticket.expires);
    req.session.field = ticket;
    await changeSession(req, "save");
    try {
      const properties = await provider.rpc(ticket, "my_properties", {});
      const result = sessionSchema.parse({
        actor_id: ticket.user,
        device_id: ticket.device,
        csrf: ticket.csrf,
        properties,
      });
      if (!result.properties.length) throw new Failure(401);
      res.json(result);
    } catch (error) {
      await changeSession(req, "destroy");
      await provider.end(ticket);
      throw error;
    }
  });
  app.use("/api", async (req, res, next) => {
    const t = req.session.field;
    if (!t) throw new Failure(401);
    if (req.get("x-csrf-token") !== t.csrf) throw new Failure(403);
    if (req.path === "/logout") {
      await changeSession(req, "destroy");
      res.clearCookie(name, {
        path: "/",
        secure,
        sameSite: "strict",
        httpOnly: true,
      });
      await provider.end(t);
      res.json({ ok: true });
      return;
    }
    if (Date.now() >= t.expires || !(await provider.verify(t))) {
      await changeSession(req, "destroy");
      throw new Failure(401);
    }
    const rpc = (name: string, args: Record<string, unknown>) =>
      provider.rpc(t, name, args);
    switch (req.path) {
      case "/sync/handshake": {
        const args = propertySchema.parse(req.body);
        const result = await rpc("access_scope", args);
        if (!result) throw new Failure(403);
        const scope = scopeSchema.parse(result);
        if (
          scope.actor_id !== t.user ||
          scope.device_id !== t.device ||
          scope.property_id !== args.p ||
          !canStore(scope, "animals")
        )
          throw new Failure(403);
        res.json({
          permit: await signPermit(
            scope,
            signingKey,
            propertyTimeZones?.[scope.property_id],
          ),
        });
        break;
      }
      case "/farm":
      case "/farm/update": {
        const update = req.path === "/farm/update";
        const args = update
          ? saveFarmSchema.parse(req.body)
          : propertySchema.parse(req.body);
        if (update) {
          if (t.assurance !== "aal2") throw new Failure(403);
          await rpc("save_farm", args);
        }
        res.json(farmSchema.parse(await rpc("farm", { p: args.p })));
        break;
      }
      case "/sync/report": {
        const { cmd, blocker } = fileSchema.parse(req.body);
        if (cmd.actor_id !== t.user || cmd.device_id !== t.device)
          throw new Failure(403);
        const ref = await rpc("file_conflict", { cmd, blocker });
        if (ref !== cmd.op_id) throw new Failure(409);
        res.json(ref);
        break;
      }
      case "/sync/reviews-v3":
      case "/sync/reviews-v2":
      case "/sync/reviews": {
        const args = pullSchema.parse(req.body);
        const rows = reviewSchema
          .array()
          .parse(await rpc("field_reviews", args));
        if (rows.some((r) => r.command.property_id !== args.p))
          throw new Failure(403);
        res.json(
          rows.filter(
            (r) =>
              (req.path !== "/sync/reviews" ||
                r.command.kind !== "lot_change") &&
              (req.path === "/sync/reviews-v3" ||
                r.command.kind !== "group_move"),
          ),
        );
        break;
      }
      case "/sync/keep": {
        const args = keepSchema.parse(req.body);
        const current = scopeSchema.safeParse(
          await rpc("access_scope", { p: args.p }),
        );
        if (
          !current.success ||
          !current.data.owner ||
          current.data.actor_id !== t.user ||
          current.data.device_id !== t.device ||
          current.data.property_id !== args.p ||
          current.data.access_revision !== args.revision
        )
          throw new Failure(403);
        const ref = await rpc("keep_confirmed", args);
        if (ref !== args.op) throw new Failure(409);
        res.json(ref);
        break;
      }
      case "/sync/push": {
        const cmd = commandSchema.parse(req.body);
        if (cmd.actor_id !== t.user || cmd.device_id !== t.device)
          throw new Failure(403);
        res.json(receiptSchema.parse(await rpc("push_field", { cmd })));
        break;
      }
      case "/sync/animals-v4":
      case "/sync/animals-v3":
      case "/sync/animals-v2":
      case "/sync/animals":
      case "/sync/herd":
      case "/sync/pull":
        {
          const result = await rpc(
            req.path === "/sync/animals-v4"
              ? "herd_with_groups"
              : req.path === "/sync/animals-v3"
                ? "herd_with_lots"
                : req.path === "/sync/animals-v2"
                  ? "animal_snapshot_with_age"
                  : req.path === "/sync/animals"
                    ? "animal_snapshot"
                    : req.path === "/sync/herd"
                      ? "herd_snapshot"
                      : "field_snapshot",
            pullSchema.parse(req.body),
          );
          snapshotSchema.parse(result);
          res.json(result);
        }
        break;
      case "/team":
      case "/team/update": {
        if (t.assurance !== "aal2") throw new Failure(403);
        const update = req.path === "/team/update";
        const args = update
          ? updateSchema.parse(req.body)
          : propertySchema.parse(req.body);
        if (update) await rpc("set_member", args);
        res.json(teamSchema.parse(await rpc("team", { p: args.p })));
        break;
      }
      default:
        next();
    }
  });
  const errors: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(new Failure(503));
    const status =
      error instanceof Failure
        ? error.status
        : error?.name === "ZodError" || error instanceof SyntaxError
          ? 400
          : error?.status === 413
            ? 413
            : 503;
    res.status(status).json({ error: "Operação indisponível." });
  };
  app.use(errors);
  return app;
}
