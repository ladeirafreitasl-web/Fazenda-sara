import "fake-indexeddb/auto";
import { it, expect, vi } from "vitest";
import { signPermit } from "../server/auth";
import { Vault, vaultId } from "../src/data/local/vault";
import {
  enqueueMany,
  synchronize,
  ConnectionFailure,
  type Transport,
} from "../src/sync/field";
import type { Command } from "../src/domain/field";

it("API simulada · 500 operações, 12h sem rede, interrupções, reinício e recibos repetidos", async () => {
  const id = () => crypto.randomUUID();
  const scope = {
    property_id: id(),
    actor_id: id(),
    device_id: id(),
    owner: false,
    access_revision: "1.1.1",
    permissions: ["animals.read", "animals.create", "animals.offline"],
    valid_until: Math.floor(Date.now() / 1000) + 86400,
  };
  const keys = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign", "verify"],
  );
  const permit = await signPermit(scope, keys.privateKey);
  const key = await vaultId(scope),
    phrase = id();
  const v = await Vault.unlock(key, phrase, keys.publicKey, permit);
  for (let i = 0; i < 5; i++)
    await enqueueMany(
      v,
      Array.from({ length: 100 }, () => ({
        kind: "animals",
        sex: "F",
        born_on: null,
      })),
    );
  const initial = v.read().outbox;
  v.lock();
  const stored = new Map<string, { cmd: Command; seq: string }>();
  const cuts = new Set([17, 233, 499]);
  let pulls = 0;
  const api: Transport = {
    async push(cmd) {
      const prior = stored.get(cmd.op_id);
      if (prior) expect(cmd).toEqual(prior.cmd);
      const entry = prior ?? { cmd, seq: String(stored.size + 1) };
      stored.set(cmd.op_id, entry);
      if (cuts.delete(stored.size)) throw new ConnectionFailure();
      return {
        status: "applied",
        op_id: cmd.op_id,
        id: cmd.data.id,
        seq: entry.seq,
      };
    },
    async pull() {
      if (!pulls++) throw new ConnectionFailure();
      return {
        seq: String(stored.size),
        weights: [],
        animals: Array.from(stored.values(), ({ cmd }) => ({
          ...cmd.data,
          version: "1",
        })),
      };
    },
  };
  const now = Date.now();
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(now + 12 * 3600000);
    for (let i = 0; i < 4; i++) {
      const retry = await Vault.unlock(key, phrase, keys.publicKey);
      await expect(synchronize(retry, api)).rejects.toBeInstanceOf(
        ConnectionFailure,
      );
      expect(retry.read().outbox).toEqual(initial);
      retry.lock();
    }
    const final = await Vault.unlock(key, phrase, keys.publicKey);
    await synchronize(final, api);
    const result = final.read();
    expect(result.outbox).toEqual([]);
    expect(result.confirmed).toBe(500);
    expect(result.recent).toHaveLength(50);
    expect(result.base.animals).toHaveLength(500);
    expect(stored.size).toBe(500);
    expect(result.lastSync).toBe(Date.now());
    final.lock();
    vi.setSystemTime(now + 25 * 3600000);
    await expect(Vault.unlock(key, phrase, keys.publicKey)).rejects.toThrow();
  } finally {
    vi.useRealTimers();
  }
}, 45000);
