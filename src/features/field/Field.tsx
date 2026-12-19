import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import { Card, CardTitle } from "../../components/ui/card";
import { canStore, type Session } from "../../domain/field";
import {
  Vault,
  blockLocal,
  localIds,
  vaultId,
  type Payload,
} from "../../data/local/vault";
import {
  AccessDenied,
  enqueue,
  projection,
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
import { Team } from "./Team";

const tabId = crypto.randomUUID?.();
const input = "mt-1 block w-full min-w-0 rounded-lg border bg-card p-3";
const layout = "space-y-4 p-5 sm:p-7";
const format = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});
const reasons: Record<string, string> = {
  dependency: "Depende de outro registro",
  version: "Versão divergente",
  integrity: "Dados incompatíveis",
  conflict: "Revisar registro",
  before_birth: "Data anterior ao nascimento",
  reused_id: "Identificador já utilizado",
};

export default function Field() {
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
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const view = data && projection(data);
  const pending = new Set(data?.outbox.map((item) => item.data.id));
  const online = !!session;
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
      if (error instanceof AccessDenied || error instanceof SessionExpired) {
        vault?.lock();
        setSession(undefined);
        setData(undefined);
        setVault(undefined);
        setMessage(
          "Acesso indisponível. Confira a identificação e a autorização do aparelho.",
        );
      } else {
        setMessage(failure);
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
  return (
    <main
      className={`mx-auto space-y-5 px-4 py-7 text-[.95rem] sm:py-12 [&_button]:inline-flex [&_button]:items-center [&_button]:justify-center [&_button]:gap-2 [&_button]:rounded-xl [&_button]:bg-primary [&_button]:px-4 [&_button]:py-3 [&_button]:font-semibold [&_button]:text-card [&_button]:shadow-action [&_button:hover]:bg-primary-hover [&_button:disabled]:opacity-50 [&_input]:accent-primary ${vault ? "max-w-4xl" : "max-w-xl"}`}
    >
      <header className="flex flex-wrap items-center gap-4">
        <img src="/marca.svg" width="60" height="60" alt="" />
        <div className="grow">
          <p className="text-xs font-bold tracking-[.2em] text-primary">
            VALE DAS ARARAS
          </p>
          <h1 className="font-serif text-3xl font-semibold">
            Caderno de campo
          </h1>
        </div>
        {(session || vault) && (
          <button disabled={busy} onClick={() => void logout()}>
            <LockKeyhole size={17} /> {session ? "Sair" : "Bloquear"}
          </button>
        )}
      </header>
      <p
        role="status"
        className="rounded-xl border-l-4 border-accent bg-card px-4 py-3 empty:hidden"
      >
        {busy ? "Aguarde…" : message}
      </p>
      {!session && !vault && (
        <>
          <Card className={layout}>
            <CardTitle>Acesso individual</CardTitle>
            {!ready && (
              <p className="rounded-lg bg-muted p-3">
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
              <summary className="cursor-pointer font-semibold text-primary">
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
      {vault && view && data && (
        <>
          <Card className={layout}>
            <CardTitle>{current?.name ?? "Cópia de campo"}</CardTitle>
            <div className="flex flex-wrap gap-4 text-primary">
              {[
                [view.animals.length, "Animais"],
                [view.weights.length, "Pesagens"],
                [data.outbox.length, "Pendências"],
                [data.conflicts.length, "Conflitos"],
              ].map(([n, label]) => (
                <div key={label} className="min-w-24 flex-1">
                  <strong className="block font-serif text-3xl">{n}</strong>
                  {label}
                </div>
              ))}
            </div>
            <p>
              Cofre {vault.id.slice(0, 12)} · Acesso até{" "}
              {format.format(vault.expires)} · Revisão confirmada{" "}
              {data.base.seq}
            </p>
            <p className="rounded-xl bg-muted p-3">
              Os lançamentos ficam neste aparelho até a próxima sincronização.{" "}
              {online
                ? "Sincronize antes de encerrar o turno."
                : "Bloqueie o cofre e entre novamente com conexão para enviar os registros."}
            </p>
            {session && (
              <button
                disabled={disabled}
                onClick={() =>
                  void run(async () => {
                    await synchronize(vault, transport(session));
                    setData(vault.read());
                    setMessage(
                      "Cópia conferida. Revise eventuais conflitos abaixo.",
                    );
                  }, "Não foi possível confirmar a sincronização. A fila local foi preservada.")
                }
              >
                <RefreshCw size={17} />
                Sincronizar
              </button>
            )}
          </Card>
          <div className="grid gap-5 sm:grid-cols-2">
            {vault.scope.permissions.includes("animals.create") && (
              <Card className={layout}>
                <CardTitle>Novo animal</CardTitle>
                <form
                  className="space-y-4"
                  onSubmit={submit(async (f) => {
                    const op = await enqueue(vault, {
                      kind: "animals",
                      sex: f.get("sex") === "M" ? "M" : "F",
                      born_on: String(f.get("born")) || null,
                    });
                    setData(vault.read());
                    setMessage(
                      "Animal salvo no aparelho. Código permanente " +
                        op.data.id,
                    );
                  }, "Não foi possível registrar. Confira o nascimento e o espaço disponível.")}
                >
                  <label className="block">
                    Sexo
                    <select className={input} required name="sex">
                      <option value="">Selecione</option>
                      <option value="F">Fêmea</option>
                      <option value="M">Macho</option>
                    </select>
                  </label>
                  <label className="block">
                    Nascimento, se conhecido
                    <input className={input} name="born" type="date" />
                  </label>
                  <button disabled={disabled}>Cadastrar no aparelho</button>
                </form>
              </Card>
            )}
            {canStore(vault.scope, "weights") &&
              vault.scope.permissions.includes("weights.create") && (
                <Card className={layout}>
                  <CardTitle>Nova pesagem</CardTitle>
                  <form
                    className="space-y-4"
                    onSubmit={submit(async (f) => {
                      await enqueue(vault, {
                        kind: "weights",
                        animal_id: String(f.get("animal")),
                        weight_kg: String(f.get("kg")),
                      });
                      setData(vault.read());
                      setMessage("Pesagem salva no aparelho.");
                    }, "Confira o peso, conflitos e possíveis repetições no último minuto.")}
                  >
                    <label className="block">
                      Código permanente
                      <select className={input} required name="animal">
                        <option value="">Selecione o animal</option>
                        {view.animals.map((a) => (
                          <option key={a.id}>{a.id}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      Peso em kg
                      <input
                        className={input}
                        name="kg"
                        inputMode="decimal"
                        required
                      />
                    </label>
                    <button disabled={disabled || !view.animals.length}>
                      Registrar no aparelho
                    </button>
                  </form>
                </Card>
              )}
          </div>
          {data.conflicts.length > 0 && (
            <Card className={layout}>
              <CardTitle>Conferência necessária</CardTitle>
              {data.conflicts.map(({ command, reason }) => (
                <p className="break-all" key={command.op_id}>
                  {reasons[reason] ?? "Revisar registro"} ·{" "}
                  {command.kind === "weights"
                    ? command.data.weight_kg + " kg · " + command.data.animal_id
                    : command.data.id}{" "}
                  · Operação {command.op_id}
                </p>
              ))}
            </Card>
          )}
          <Card className={layout}>
            <CardTitle>Registros deste aparelho</CardTitle>
            <details>
              <summary className="cursor-pointer">
                Animais ({view.animals.length})
              </summary>
              {view.animals.map((a) => (
                <p key={a.id} className="break-all border-t py-3">
                  {pending.has(a.id) && <strong>Pendente · </strong>}
                  {a.id} · {a.sex === "F" ? "Fêmea" : "Macho"} ·{" "}
                  {a.born_on ?? "Nascimento desconhecido"}
                </p>
              ))}
            </details>
            {canStore(vault.scope, "weights") && (
              <details>
                <summary className="cursor-pointer">
                  Pesagens ({view.weights.length})
                </summary>
                {view.weights.map((w) => (
                  <p key={w.id} className="break-all border-t py-3">
                    {pending.has(w.id) && <strong>Pendente · </strong>}
                    {format.format(Date.parse(w.occurred_at))} ·{" "}
                    {w.weight_kg.replace(".", ",")} kg · {w.animal_id}
                  </p>
                ))}
              </details>
            )}
          </Card>
        </>
      )}
      {session && property && vault?.scope.owner && (
        <Team key={property} session={session} p={property} />
      )}
      {!session && !vault && (
        <a
          className="block text-center font-semibold text-primary underline"
          href="/"
        >
          Ver painel de demonstração
        </a>
      )}
    </main>
  );
}
