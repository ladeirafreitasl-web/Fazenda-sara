import { AppearanceSettings } from "@/components/AppearanceSettings";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CloudCheck,
  CloudOff,
  CloudUpload,
  LockKeyhole,
  PenLine,
  Plus,
  RefreshCw,
} from "lucide-react";
import { herdDistribution } from "@/lib/herdDistribution";
import { HerdDistribution } from "@/components/HerdDistribution";
import { Brand } from "../../components/Identity";
import {
  Administration,
  RanchGate,
  Reports,
  LandMap,
  Weighing,
  FieldBook,
} from "@/components/FarmIcons";
import { Cattle } from "../../components/Cattle";
import {
  canStore,
  phases,
  type Session,
  type Snapshot,
} from "../../domain/field";
import type { Payload, Vault } from "../../data/local/vault";
import {
  canIdentify,
  canWrite,
  enqueueMany,
  projection,
  synchronize,
  target,
} from "../../sync/field";
import { transport } from "./api";
import { herd, indicators, sexName, type Animal } from "./herd";
import { integer, kg } from "./fieldFormat";
import { Lots } from "./Lots";
import { HerdList } from "./HerdList";
import { AnimalForm, type Save } from "./AnimalForm";
import { AnimalProfile } from "./AnimalProfile";
import { Farm } from "./Farm";
import { Team } from "./Team";
import "./workspace.css";

type Page =
  | "Rebanho"
  | "Indicadores"
  | "Propriedade"
  | "Equipe"
  | "Lotes"
  | "Pesagens"
  | "Ficha"
  | "Novo animal"
  | "Editar ficha"
  | "Sincronização";
interface Props {
  initialArea?: "Rebanho" | "Lotes";
  vault: Vault;
  data: Payload;
  session?: Session;
  name?: string;
  busy: boolean;
  message: string;
  logout: () => Promise<void>;
  refresh: (payload: Payload) => void;
  notify: (value: string) => void;
  run: (action: () => Promise<void>, failure: string) => Promise<void>;
}
const reason: Record<string, string> = {
  version: "Versão divergente",
  integrity: "Dados incompatíveis",
  dependency: "Depende de outro registro",
  reused_id: "Identificador já utilizado",
  before_birth: "Data anterior ao nascimento",
};
function Overview({ base, showLots }: { base: Snapshot; showLots: boolean }) {
  const m = indicators(base);
  // Mostrar fases vazias sem reclassificar os animais sem informação.
  const phaseCounts = new Map<string, number>(phases.map((name) => [name, 0]));
  for (const [name, count] of m.phases) phaseCounts.set(name, count);
  const values = [
    ["Total de fichas", m.total, Reports],
    ["Animais ativos", m.active, Cattle],
    ["Entradas", m.entries, ArrowDownLeft],
    ["Saídas", m.exits, ArrowUpRight],
    ...(showLots ? [["Lotes ativos", m.lots, RanchGate] as const] : []),
  ] as const;
  function bars(title: string, list: [string, number][]) {
    return (
      <div className="sheet">
        <h2>{title}</h2>
        {!list.length && <p>Sem animais ativos confirmados.</p>}
        {list.map(([label, n]) => (
          <div key={label}>
            <div className="flex justify-between gap-2">
              <span>{label}</span>
              <strong>{integer(n)}</strong>
            </div>
            <div className="bar">
              <div style={{ width: (100 * n) / m.active + "%" }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      <p className="notice">
        Somente dados confirmados até a revisão {base.seq}. As entradas contam
        os cadastros com evento de entrada. As distribuições consideram o
        rebanho ativo.
      </p>
      <div className="metrics">
        {values.map(([label, n, Icon]) => (
          <div key={label}>
            <span className="flex items-center gap-2">
              <Icon aria-hidden="true" />
              {label}
            </span>
            <strong>{integer(n)}</strong>
          </div>
        ))}
      </div>
      <div className="two">
        <section className="sheet" aria-labelledby="field-phases">
          <h2 id="field-phases">Fases produtivas</h2>
          {m.active ? (
            <HerdDistribution data={herdDistribution([...phaseCounts])} />
          ) : (
            <p>Sem animais ativos confirmados.</p>
          )}
        </section>
        {bars("Categorias", m.categories)}
      </div>
    </>
  );
}
function WeightLog({
  animals,
  save,
  view,
  busy,
  writable,
}: {
  animals: Animal[];
  save: Save;
  view: Snapshot;
  busy: boolean;
  writable: boolean;
}) {
  const labels = new Map(animals.map((a) => [a.id, a.label]));
  return (
    <section className="sheet">
      {writable && (
        <form
          className="actions"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            save([
              {
                kind: "weights",
                animal_id: String(f.get("animal")),
                weight_kg: String(f.get("kg")),
              },
            ]);
          }}
        >
          <label className="grow">
            Animal
            <select name="animal" required>
              <option value="">Selecione o animal</option>
              {animals
                .filter((a) => a.status === "active")
                .map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.label} · {a.id.slice(-8)}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Peso em kg
            <input name="kg" inputMode="decimal" required />
          </label>
          <button className="primary" disabled={busy}>
            Registrar no aparelho
          </button>
        </form>
      )}
      <h2>Histórico de pesagens</h2>
      {!view.weights.length && <p>Nenhuma pesagem registrada.</p>}
      {view.weights.map((w) => (
        <p key={w.id}>
          {new Date(w.occurred_at).toLocaleString("pt-BR")} ·{" "}
          {labels.get(w.animal_id)} ·{" "}
          <strong>{kg(Number(w.weight_kg))} kg</strong>
        </p>
      ))}
    </section>
  );
}
export function Workspace({
  initialArea = "Rebanho",
  vault,
  data,
  session,
  name,
  busy,
  message,
  logout,
  refresh,
  notify,
  run,
}: Props) {
  const { scope } = vault;
  const [title, setTitle] = useState(name ?? "Cópia de campo");
  const [page, setPage] = useState<Page>(initialArea);
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const view = projection(data);
  const animals = herd(view);
  const animal = animals.find((a) => a.id === selected);
  const [lotId, setLotId] = useState("");
  const lot = canStore(scope, "lots")
    ? view.lots.find((l) => l.id === lotId)
    : undefined;
  const scroll = useRef({ directory: 0, detail: 0 });
  function returnToLots(directory: boolean) {
    if (directory) setLotId("");
    setPage("Lotes");
    notify("");
    const top = directory ? scroll.current.directory : scroll.current.detail;
    requestAnimationFrame(() => window.scrollTo({ top }));
  }
  const connected = online && !!session;
  const nav = [
    ["Rebanho", Cattle, true],
    ["Pesagens", Weighing, canStore(scope, "weights")],
    ["Lotes", RanchGate, canStore(scope, "lots")],
    ["Indicadores", Reports, true],
    ["Propriedade", LandMap, session && scope.owner],
    ["Equipe", Administration, session && scope.owner],
  ] as const;
  const memberPage = page === "Ficha" || page === "Editar ficha";
  const activeNav =
    memberPage && lot
      ? "Lotes"
      : memberPage || page === "Novo animal"
        ? "Rebanho"
        : page;
  function go(next: Page) {
    if (next !== "Ficha" && next !== "Editar ficha") setLotId("");
    setPage(next);
    notify("");
    window.scrollTo({ top: 0 });
  }
  function select(id: string, section = 0) {
    if (page === "Lotes") scroll.current.detail = window.scrollY;
    setSelected(id);
    setTab(section);
    go("Ficha");
  }
  const save: Save = (entries) => {
    void run(async () => {
      const result = await enqueueMany(vault, entries);
      refresh(vault.read());
      const kind = entries[0].kind;
      if (kind === "register") go("Rebanho");
      if (kind === "edit" || kind === "exit") select(selected);
      if (page === "Ficha" && kind === "movements") setTab(7);
      notify(
        kind === "register"
          ? result.length === 1
            ? "Animal salvo no aparelho."
            : result.length + " animais salvos no aparelho."
          : kind === "weights"
            ? "Pesagem salva no aparelho."
            : "Registro salvo no aparelho.",
      );
    }, "Confira os campos e o espaço disponível no aparelho.");
  };
  function sync() {
    if (session)
      void run(async () => {
        await synchronize(vault, transport(session));
        const next = vault.read();
        refresh(next);
        if (memberPage && !next.base.animals.some((a) => a.id === selected))
          go("Rebanho");
        notify(
          next.conflicts.length
            ? "Sincronização com conflitos. Abra a fila para conferir."
            : "Sincronização confirmada.",
        );
      }, "Não foi possível conferir a sincronização. As pendências foram preservadas.");
  }
  const pending = data.outbox.length,
    conflicts = data.conflicts.length;
  const state = conflicts
    ? conflicts + " em conflito"
    : pending
      ? integer(pending) + (pending === 1 ? " pendência" : " pendências")
      : connected
        ? "Fila em dia"
        : "Acesso local";
  const editing = page === "Editar ficha" || page === "Novo animal";
  return (
    <div className="field-ui">
      <header>
        <div className="topline">
          <Brand />
          <AppearanceSettings compact />
          <span className="current-farm">
            <LandMap aria-hidden="true" />
            {title}
          </span>
          <div className="tools">
            <button
              className="sync-state"
              data-tone={
                conflicts
                  ? "danger"
                  : pending || !connected
                    ? "warning"
                    : "success"
              }
              onClick={() => go("Sincronização")}
            >
              {!connected ? (
                <CloudOff />
              ) : pending || conflicts ? (
                <CloudUpload />
              ) : (
                <CloudCheck />
              )}
              {state}
            </button>
            {session && (
              <button
                className="outline sync-button"
                onClick={sync}
                disabled={busy || !connected || editing}
                aria-label="Sincronizar"
              >
                <RefreshCw />
                <span>Sincronizar</span>
              </button>
            )}
            <button
              aria-label={session ? "Sair" : "Bloquear"}
              title={session ? "Sair" : "Bloquear"}
              disabled={busy}
              onClick={() => void logout()}
            >
              <LockKeyhole />
            </button>
          </div>
        </div>
        <nav className="field-nav" aria-label="Áreas operacionais">
          {nav.map(
            ([label, Icon, allowed]) =>
              allowed && (
                <button
                  key={label}
                  aria-pressed={activeNav === label}
                  onClick={() => go(label)}
                >
                  <Icon />
                  {label}
                </button>
              ),
          )}
        </nav>
      </header>
      <main>
        <div
          className={page === "Lotes" ? "field-hero lot-hero" : "field-hero"}
        >
          <div>
            {page === "Lotes" && lot ? (
              <button onClick={() => returnToLots(true)}>
                <ArrowLeft />
                Todos os lotes
              </button>
            ) : memberPage && lot ? (
              <button onClick={() => returnToLots(false)}>
                <ArrowLeft />
                Voltar ao lote
              </button>
            ) : editing || memberPage ? (
              <button onClick={() => go("Rebanho")}>
                <ArrowLeft />
                Rebanho
              </button>
            ) : (
              <div className="eyebrow">
                <FieldBook />
                Caderno de campo
              </div>
            )}
            <h1>
              {page === "Lotes" && lot ? (
                <>
                  <span className="lot-code">{lot.code}</span>
                  {lot.name}
                </>
              ) : page === "Ficha" && animal ? (
                animal.tag ? (
                  "Brinco " + animal.tag
                ) : (
                  "Animal " + animal.label
                )
              ) : (
                page
              )}
            </h1>
            {page === "Rebanho" && (
              <p>
                {integer(animals.filter((a) => a.status === "active").length)}{" "}
                ativos · {integer(animals.length)} fichas locais
              </p>
            )}
            {page === "Ficha" && animal && (
              <p>
                {[
                  sexName(animal.sex),
                  animal.record?.breed,
                  animal.record?.category,
                  animal.record?.phase,
                  animal.status === "closed" ? "Encerrado" : "Ativo",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
          {page === "Rebanho" && canWrite(scope, "register") && (
            <button className="primary" onClick={() => go("Novo animal")}>
              <Plus />
              Novo animal
            </button>
          )}
          {page === "Ficha" &&
            animal?.status === "active" &&
            canWrite(scope, "edit") && (
              <button className="primary" onClick={() => go("Editar ficha")}>
                <PenLine />
                Editar ficha
              </button>
            )}
        </div>
        <p
          role="status"
          aria-busy={busy}
          className="notice empty:hidden"
          data-tone={conflicts && !busy ? "danger" : undefined}
        >
          {busy ? "Aguarde…" : message}
        </p>
        {!connected && (
          <p className="notice" data-tone="warning">
            {session
              ? "Sem conexão. Sincronize quando a rede voltar."
              : "Cópia local desbloqueada. Para sincronizar, bloqueie e entre novamente com conexão."}
          </p>
        )}
        {page === "Rebanho" && (
          <HerdList
            animals={animals}
            scope={scope}
            data={data}
            select={select}
          />
        )}
        {page === "Indicadores" && (
          <Overview base={data.base} showLots={canStore(scope, "lots")} />
        )}
        {page === "Propriedade" && session && (
          <Farm session={session} p={scope.property_id} rename={setTitle} />
        )}
        {page === "Equipe" && session && (
          <Team session={session} p={scope.property_id} />
        )}
        {page === "Pesagens" && (
          <WeightLog
            key={view.weights.length}
            view={view}
            animals={animals}
            busy={busy}
            writable={canWrite(scope, "weights")}
            save={save}
          />
        )}
        {editing && (
          <AnimalForm
            animal={page === "Editar ficha" ? animal : undefined}
            animals={animals}
            save={save}
            busy={busy}
            tags={canIdentify(scope)}
          />
        )}
        {page === "Ficha" && animal && (
          <AnimalProfile
            timeZone={vault.timeZone}
            key={animal.id}
            animal={animal}
            animals={animals}
            view={view}
            scope={scope}
            save={save}
            busy={busy}
            select={select}
            initial={tab}
          />
        )}
        {canStore(scope, "lots") &&
          (page === "Lotes" || (lot && memberPage)) && (
            <div hidden={page !== "Lotes"} className="lot-board">
              <Lots
                timeZone={vault.timeZone}
                scope={scope}
                view={view}
                animals={animals}
                data={data}
                current={lot}
                open={(id) => {
                  scroll.current.directory = window.scrollY;
                  setLotId(id);
                  notify("");
                  window.scrollTo(0, 0);
                }}
                select={select}
                save={save}
                busy={busy}
              />
              <small className="lot-revision">
                Base confirmada · revisão {data.base.seq}
                {!!pending && " · Pendências fora dos cálculos"}
              </small>
            </div>
          )}
        {page === "Sincronização" && (
          <section className="sheet">
            <h2>
              {integer(pending)} pendentes · {integer(conflicts)} conflitos
            </h2>
            <p>
              Cofre {vault.id.slice(0, 12)} · Acesso até{" "}
              {new Date(vault.expires).toLocaleString("pt-BR")} · Revisão
              confirmada {data.base.seq}
            </p>
            <p>
              Sincronize antes de encerrar o turno. Guarde as pendências neste
              aparelho até a confirmação do servidor.
            </p>
            {data.outbox.map((op) => (
              <p key={op.op_id} className="text-warning font-semibold">
                Pendente ·{" "}
                {animals.find((a) => a.id === target(op))?.label ?? target(op)}{" "}
                · {new Date(op.occurred_at).toLocaleString("pt-BR")}
              </p>
            ))}
            {conflicts > 0 && (
              <p className="notice" data-tone="danger">
                As operações em conflito continuam isoladas para conferência.
                Não limpe o cofre. A resolução assistida ainda está pendente.
              </p>
            )}
            {data.conflicts.map(({ command, reason: why }) => (
              <p key={command.op_id} className="text-danger">
                <b>{reason[why] ?? "Revisar registro"}</b> ·{" "}
                {command.kind === "weights"
                  ? command.data.weight_kg + " kg · "
                  : ""}
                {target(command)} · Operação {command.op_id}
              </p>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
