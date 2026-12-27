import { panelTotals } from "./herd";
import { AppearanceSettings } from "@/components/AppearanceSettings";
import { useLayoutEffect, useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { Brand, Relief } from "../../components/Identity";
import { Card, CardTitle } from "../../components/ui/card";
import { canStore, type Session } from "../../domain/field";
import {
  Vault,
  blockLocal,
  PreviousAccess,
  localIds,
  vaultId,
  type Payload,
} from "../../data/local/vault";
import {
  ConnectionFailure,
  AccessDenied,
  InvalidEntry,
  synchronize,
} from "../../sync/field";
import {
  configured,
  deviceId,
  publicKey,
  request,
  SessionExpired,
  signIn,
  transport,
} from "./api";
import type { FieldProps } from "./shell";
import { Workspace } from "./Workspace";

const tabId = crypto.randomUUID?.();
const input =
  "mt-1.5 block w-full min-w-0 rounded-control border border-input bg-card p-3 text-base font-normal";
const layout = "space-y-4 p-5 sm:p-7";
export default function Field({ shell }: FieldProps) {
  const [device] = useState(() => {
    try {
      return deviceId();
    } catch {
      return "";
    }
  });
  const [ids, setIds] = useState<string[]>([]);
  const [session, setSession] = useState<Session>();
  const [property, setProperty] = useState("");
  const [vault, setVault] = useState<Vault>();
  const [data, setData] = useState<Payload>();
  // O painel recebe somente totais da última cópia confirmada. A fila continua no cofre.
  const onConfirmed = shell?.onConfirmed;
  const base = data?.base;
  useLayoutEffect(() => {
    if (!vault || !base || !onConfirmed || !canStore(vault.scope, "animals"))
      return;
    onConfirmed(panelTotals(base, canStore(vault.scope, "lots")));
    return () => onConfirmed();
  }, [vault, base, onConfirmed]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const ready =
    configured &&
    !!device &&
    !!crypto.subtle &&
    typeof BroadcastChannel !== "undefined";
  useEffect(() => {
    if (ready)
      void localIds()
        .then(setIds)
        .catch(() => setMessage("Armazenamento local indisponível."));
  }, [ready]);
  useEffect(() => {
    if (!ready) return;
    const channel = new BroadcastChannel("vda-lock");
    const lock = () => {
      vault?.lock();
      location.reload();
    };
    channel.onmessage = (e) => {
      if (e.data !== tabId) lock();
    };
    const logout = () => {
      channel.postMessage(tabId);
      if (session) void request("logout", {}, session).catch(() => {});
      lock();
    };
    let timer: number;
    function reset() {
      clearTimeout(timer);
      if (session || vault)
        timer = window.setTimeout(
          logout,
          Math.max(
            0,
            Math.min(300000, (vault?.expires ?? Infinity) - Date.now()),
          ),
        );
    }
    reset();
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    window.addEventListener("pageshow", onRestore);
    function onRestore(e: PageTransitionEvent) {
      if (e.persisted) lock();
    }
    return () => {
      channel.close();
      clearTimeout(timer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
      window.removeEventListener("pageshow", onRestore);
    };
  }, [ready, session, vault]);

  async function run(action: () => Promise<void>, failure: string) {
    if (busy || retry) return;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      if (
        error instanceof AccessDenied ||
        error instanceof PreviousAccess ||
        error instanceof SessionExpired
      ) {
        vault?.lock();
        setSession(undefined);
        setData(undefined);
        setVault(undefined);
        // A central também pode ter sido aberta pelo painel. Mostre o bloqueio na tela de acesso.
        if (shell?.area === "Visão geral") shell.navigate("Rebanho");
        setMessage(
          error instanceof SessionExpired
            ? "Sessão expirada. Entre novamente. A fila local foi preservada."
            : "Acesso bloqueado por segurança. O envio foi interrompido. As pendências permanecem protegidas até a revisão das permissões.",
        );
      } else {
        setMessage(
          error instanceof InvalidEntry
            ? error.message
            : error instanceof ConnectionFailure
              ? "Falha temporária de conexão. As pendências foram preservadas. Tente novamente."
              : failure,
        );
        setRetry(true);
        setTimeout(() => setRetry(false), 3000);
      }
    } finally {
      setBusy(false);
    }
  }
  function submit(action: (form: FormData) => Promise<void>, failure: string) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      if (form.querySelector("input[type=password]")) form.reset();
      void run(async () => {
        await action(values);
        form.reset();
      }, failure);
    };
  }
  async function open(form: FormData) {
    const key = await publicKey();
    let id = String(form.get("vault"));
    let permit: string | undefined;
    if (session) {
      id = await vaultId({ ...session, property_id: property });
      try {
        permit = z
          .object({ permit: z.string() })
          .parse(
            await request("sync/handshake", { p: property }, session),
          ).permit;
      } catch (error) {
        if (error instanceof AccessDenied) await blockLocal(id);
        throw error;
      }
    } else if (navigator.onLine) {
      // A rede do aparelho pode estar ligada sem conseguir alcançar o servidor.
      try {
        const available = await fetch("/api/health", {
          cache: "no-store",
          signal: AbortSignal.timeout(2500),
        });
        if (available.ok) {
          setMessage(
            "Servidor disponível. Entre com seu código para renovar o acesso.",
          );
          return;
        }
      } catch {
        /* Sem conexão com a API. */
      }
    }
    const opened = await Vault.unlock(
      id,
      String(form.get("phrase")),
      key,
      permit,
    );
    if (opened.scope.device_id !== device) throw Error();
    if (session) await synchronize(opened, transport(session));
    setData(opened.read());
    setVault(opened);
    void navigator.storage?.persist?.().catch(() => false);
  }
  async function logout() {
    vault?.lock();
    setVault(undefined);
    setData(undefined);
    const channel = new BroadcastChannel("vda-lock");
    channel.postMessage(tabId);
    channel.close();
    setSession(undefined);
    if (session) {
      try {
        await request("logout", {}, session);
      } catch {
        setMessage("Cofre bloqueado. A saída no servidor não foi confirmada.");
        return;
      }
    }
    location.reload();
  }
  const phrase = (
    <label className="block">
      Frase local do cofre
      <input
        className={input}
        minLength={16}
        type="password"
        autoComplete="off"
        name="phrase"
        required
      />
      <span className="mt-2 block text-sm text-muted-foreground">
        Use pelo menos 16 caracteres e uma frase diferente da senha de acesso.
        Sem ela, pendências podem ser perdidas.
      </span>
    </label>
  );
  const disabled = busy || retry;
  const failure =
    "Não foi possível abrir o cofre. Confira a frase, a validade do acesso e a conexão.";
  const current = session?.properties.find((item) => item.id === property);
  if (vault && data)
    return (
      <Workspace
        shell={shell}
        vault={vault}
        data={data}
        refresh={setData}
        session={session}
        name={current?.name}
        busy={disabled}
        message={message}
        notify={setMessage}
        run={run}
        logout={logout}
      />
    );
  return (
    <main className="access mx-auto max-w-xl px-4 py-6 sm:py-12">
      <header className="access-header">
        <Relief />
        {!shell && <Brand />}
        <div className="access-actions">
          {!shell && <AppearanceSettings compact />}
          {(session || vault) && (
            <button disabled={busy} onClick={() => void logout()}>
              <LockKeyhole size={17} /> {session ? "Sair" : "Bloquear"}
            </button>
          )}
        </div>
        <h1>
          {shell ? (
            shell.area
          ) : (
            <>
              Caderno <em>de</em> campo
            </>
          )}
        </h1>
      </header>
      <p
        role="status"
        aria-busy={busy}
        className="notice empty:hidden"
        data-tone={busy ? undefined : "warning"}
      >
        {busy
          ? session
            ? "Conferindo acesso e sincronizando pendências…"
            : "Aguarde…"
          : message}
      </p>
      {!session && !vault && (
        <>
          <Card className={layout}>
            <CardTitle>Acesso individual</CardTitle>
            {!ready && (
              <p className="notice" data-tone="warning">
                O acesso de campo precisa da configuração local do servidor e da
                chave pública deste aparelho.
              </p>
            )}
            <form
              onSubmit={submit(async (form) => {
                const next = await signIn(form, device);
                setSession(next);
                setProperty(next.properties[0].id);
                const channel = new BroadcastChannel("vda-lock");
                channel.postMessage(tabId);
                channel.close();
              }, "Não foi possível entrar. Confira se a API local está disponível.")}
            >
              <fieldset className="space-y-4" disabled={disabled || !ready}>
                <label className="block">
                  Código individual
                  <input
                    className={input}
                    autoComplete="username"
                    name="code"
                    pattern="[A-Za-z0-9]{8,20}"
                    required
                  />
                </label>
                <label className="block">
                  Senha
                  <input
                    className={input}
                    autoComplete="current-password"
                    name="password"
                    type="password"
                    required
                  />
                </label>
                <label className="block">
                  Segundo fator, se habilitado
                  <input
                    className={input}
                    name="otp"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    autoComplete="one-time-code"
                  />
                </label>
                <button className="w-full">
                  <ShieldCheck size={18} />
                  Entrar
                </button>
              </fieldset>
            </form>
            <details className="text-sm">
              <summary className="cursor-pointer py-3 font-semibold text-primary">
                Identificador para autorizar este aparelho
              </summary>
              <code className="mt-2 block break-all">
                {device || "Indisponível"}
              </code>
            </details>
          </Card>
          {ids.length > 0 && (
            <Card className={layout}>
              <CardTitle>Trabalhar sem conexão</CardTitle>
              <form className="space-y-4" onSubmit={submit(open, failure)}>
                <label className="block">
                  Cofre autorizado
                  <select className={input} name="vault">
                    {ids.map((id) => (
                      <option key={id} value={id}>
                        {id.slice(0, 12)}
                      </option>
                    ))}
                  </select>
                </label>
                {phrase}
                <button disabled={disabled}>Desbloquear cópia local</button>
              </form>
            </Card>
          )}
        </>
      )}
      {session && !vault && (
        <Card className={layout}>
          <CardTitle>Preparar para o campo</CardTitle>
          <form className="space-y-4" onSubmit={submit(open, failure)}>
            <label className="block">
              Propriedade
              <select
                className={input}
                value={property}
                onChange={(e) => setProperty(e.target.value)}
              >
                {session.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {phrase}
            <p>
              Na primeira abertura, escolha uma frase. Ao retornar, use a mesma
              para enviar as pendências deste cofre.
            </p>
            <button disabled={disabled}>Abrir e sincronizar</button>
          </form>
        </Card>
      )}
      {!shell && !session && !vault && (
        <a
          className="block py-3 text-center font-semibold text-primary underline underline-offset-4"
          href="/"
        >
          Ver painel de demonstração
        </a>
      )}
    </main>
  );
}
