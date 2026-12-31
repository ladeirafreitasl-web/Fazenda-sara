import { sessionSchema, type Session } from "../../domain/field";
import {
  AccessDenied,
  StaleReview,
  ConnectionFailure,
  type Transport,
} from "../../sync/field";

export class SessionExpired extends Error {}
export const configured = !!(
  import.meta.env.VITE_OFFLINE_PUBLIC_X && import.meta.env.VITE_OFFLINE_PUBLIC_Y
);
export function publicKey() {
  return crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      x: import.meta.env.VITE_OFFLINE_PUBLIC_X,
      y: import.meta.env.VITE_OFFLINE_PUBLIC_Y,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
}
export function deviceId() {
  const key = "vda-field-device";
  const id = localStorage.getItem(key) ?? crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}
export async function request(path: string, body: unknown, session?: Session) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    keepalive: path === "logout",
    signal: AbortSignal.timeout(20000),
    headers: {
      "content-type": "application/json",
      ...(session ? { "x-csrf-token": session.csrf } : {}),
    },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new ConnectionFailure();
  });
  if (response.status === 409) throw new StaleReview();
  if (response.status >= 500) throw new ConnectionFailure();
  if (response.status === 401) throw new SessionExpired();
  if (response.status === 403) throw new AccessDenied();
  if (!response.ok) throw Error();
  return response.json() as Promise<unknown>;
}
export async function signIn(form: FormData, device_id: string) {
  const data = await request("session", {
    code: form.get("code"),
    password: form.get("password"),
    otp: form.get("otp") || undefined,
    device_id,
  });
  return sessionSchema.parse(data);
}
export function transport(session: Session): Transport {
  return {
    reviews: (p, revision) =>
      request("sync/reviews-v2", { p, revision }, session),
    report: (cmd, blocker) => request("sync/report", { cmd, blocker }, session),
    keep: (args) => request("sync/keep", args, session),
    push: (op) => request("sync/push", op, session),
    pull: (p, revision) => request("sync/animals-v3", { p, revision }, session),
  };
}
