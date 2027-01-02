import { GroupMove } from "./GroupMove";
import { GroupJournal } from "./GroupJournal";
import { ArrowRightLeft } from "lucide-react";
import { movementTab } from "./profileSections";
import { typeNames } from "@/domain/identification";
import { WeightLog } from "./WeightLog";
import { AnimalPicker } from "./AnimalPicker";
import { createPortal } from "react-dom";
import type { FieldProps } from "./shell";
import { MovementList } from "./MovementList";
import { MoveRight } from "lucide-react";
import { AppearanceSettings } from "@/components/AppearanceSettings";
import { useState, useEffect, useRef, useMemo } from "react";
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
import { canStore, type Session, type Snapshot } from "../../domain/field";
import type { Payload, Vault } from "../../data/local/vault";
import {
  canIdentify,
  canWrite,
  enqueueMany,
  projection,
  synchronize,
  keepConfirmed,
  ConnectionFailure,
  StaleReview,
} from "../../sync/field";
import { SyncCenter, openReviews, type Activity } from "./SyncCenter";
import type { Review } from "../../domain/field";
import { transport } from "./api";
import { day, herd, indicators, phaseTotals, sexName } from "./herd";
import { integer } from "./fieldFormat";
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
  | "Movimentações"
  | "Pesagens"
  | "Ficha"
  | "Novo animal"
  | "Editar ficha";
interface Props extends FieldProps {
  simulation?: {
    online: boolean;
    simulate: (entries: Parameters<Save>[0]) => boolean;
    toggle: () => void;
    reset: () => void;
    decide: (item: Review, note: string) => void;
    sync: () => void;
  };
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
function Overview({ base, showLots }: { base: Snapshot; showLots: boolean }) {
  const m = indicators(base);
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
            <HerdDistribution data={herdDistribution(phaseTotals(m))} />
          ) : (
            <p>Sem animais ativos confirmados.</p>
          )}
        </section>
        {bars("Categorias", m.categories)}
      </div>
    </>
  );
}
export function Workspace({
  shell,
  simulation,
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
  const [page, setPage] = useState<Page>(shell ? "Indicadores" : initialArea);
  const [source, setSource] = useState<Page>("Rebanho");
  const quick = shell?.area === "Caderno de campo";
  const [selected, setSelected] = useState("");
  const [tab, setTab] = useState(0);
  const [network, setOnline] = useState(navigator.onLine);
  const [center, setCenter] = useState(false);
  const [activity, setActivity] = useState<Activity>();
  const [failure, fail] = useState("");
  const online = simulation?.online ?? network;
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const view = useMemo(() => projection(data), [data]);
  // Atualizar as faixas mesmo quando o caderno atravessa a meia-noite sem rede.
  const [today, setToday] = useState(day);
  useEffect(() => {
    const updateDay = () => setToday(day());
    const timer = window.setInterval(updateDay, 60000);
    document.addEventListener("visibilitychange", updateDay);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", updateDay);
    };
  }, []);
  const animals = useMemo(() => herd(view, today), [view, today]);
  const [group, setGroup] = useState<string>();
  const [moving, setMoving] = useState(false);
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
  const canMove = canStore(scope, "lots") && canStore(scope, "movements");
  const sections = [
    ["Indicadores", Reports, true, "Visão geral"],
    ["Rebanho", Cattle, true, "Animais"],
    ["Lotes", RanchGate, canStore(scope, "lots"), "Lotes"],
    ["Pesagens", Weighing, canStore(scope, "weights"), "Pesagens"],
    ["Movimentações", MoveRight, canMove, "Movimentações"],
  ] as const;
  const nav = [
    ["Rebanho", Cattle, true],
    ["Pesagens", Weighing, canStore(scope, "weights")],
    ["Lotes", RanchGate, canStore(scope, "lots")],
    ["Indicadores", Reports, true],
    ["Propriedade", LandMap, session && scope.owner],
    ["Equipe", Administration, session && scope.owner],
  ] as const;
  const memberPage = page === "Ficha" || page === "Editar ficha";
  const activeNav = memberPage
    ? source
    : page === "Novo animal"
      ? "Rebanho"
      : page;
  function go(next: Page) {
    if (quick) shell?.navigate("Rebanho");
    if (!shell && next !== "Ficha" && next !== "Editar ficha") setLotId("");
    setMoving(false);
    setGroup(undefined);
    setPage(next);
    notify("");
    window.scrollTo({ top: 0 });
  }
  function startGroup(origin: string) {
    go("Movimentações");
    setGroup(origin);
  }
  function select(id: string, section = 0) {
    if (!memberPage) {
      setSource(page);
      scroll.current.detail = window.scrollY;
    }
    setSelected(id);
    setTab(section);
    go("Ficha");
  }
  const save: Save = (entries) => {
    if (simulation) {
      const kind = entries[0]?.kind;
      if (!simulation.simulate(entries)) return;
      if (kind === "group_move") {
        go("Movimentações");
        notify("Movimentação coletiva pendente na simulação.");
        return;
      }
      if (kind === "edit") select(selected);
      if (kind === "register") go("Rebanho");
      notify(
        "Simulação local. Recarregue a prévia para restaurar os exemplos.",
      );
      return;
    }
    void run(async () => {
      const result = await enqueueMany(vault, entries);
      refresh(vault.read());
      const kind = entries[0].kind;
      if (kind === "group_move") {
        go("Movimentações");
        notify(
          "Movimentação coletiva salva neste aparelho. Aguardando sincronização.",
        );
        return;
      }
      if (kind === "register") go("Rebanho");
      if (kind === "edit" || kind === "exit") select(selected);
      if (page === "Ficha" && kind === "movements") setTab(movementTab);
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
  function exchange(item?: Review, note = "") {
    if (simulation) {
      if (item) simulation.decide(item, note);
      else simulation.sync();
      return;
    }
    if (!session || !connected || editing || busy) return;
    void run(async () => {
      fail("");
      setActivity({ done: 0, total: data.outbox.length });
      try {
        const channel = transport(session);
        if (item)
          await keepConfirmed(vault, channel, item, note, data.base.seq);
        else
          await synchronize(vault, channel, (done, total) => {
            if (done === total || done % 10 === 0) setActivity({ done, total });
          });
        const next = vault.read();
        refresh(next);
        if (memberPage && !next.base.animals.some((a) => a.id === selected))
          go("Rebanho");
        notify(
          item
            ? "Decisão registrada. A proposta original foi preservada."
            : openReviews(next).length
              ? "Sincronização com conflitos. Confira as propostas na central."
              : "Sincronização confirmada.",
        );
      } catch (error) {
        fail(
          error instanceof StaleReview
            ? "A base mudou. Sincronize e confira novamente antes de decidir."
            : error instanceof ConnectionFailure
              ? "Falha temporária de conexão. A fila está preservada. Tente sincronizar novamente."
              : "Confirmação indisponível. Confira os registros antes de tentar novamente.",
        );
        throw error;
      } finally {
        setActivity(undefined);
      }
    }, "Não foi possível conferir a sincronização. As pendências foram preservadas.");
  }
  const sync = () => exchange();
  const pending = data.outbox.length,
    conflicts = openReviews(data).length;
  const state = activity
    ? "Sincronizando…"
    : failure
      ? "Revisar envio"
      : conflicts
        ? conflicts + " em conflito"
        : pending
          ? integer(pending) + (pending === 1 ? " pendência" : " pendências")
          : connected
            ? "Fila em dia"
            : "Acesso local";
  const editing = page === "Editar ficha" || page === "Novo animal";
  const tools = (
    <div className="tools">
      <button
        className="sync-state"
        data-tone={
          conflicts || failure
            ? "danger"
            : pending || !connected
              ? "warning"
              : "success"
        }
        aria-label={shell ? "Central de sincronização · " + state : undefined}
        aria-haspopup="dialog"
        onClick={() => setCenter(true)}
      >
        {!connected ? (
          <CloudOff />
        ) : pending || conflicts ? (
          <CloudUpload />
        ) : (
          <CloudCheck />
        )}
        <span>{state}</span>
      </button>
      {session && !shell && (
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
  );
  return (
    <div className={shell ? "field-ui embedded-field" : "field-ui"}>
      {shell ? (
        <>
          {shell.controls &&
            createPortal(
              <div className="field-ui integrated-tools">{tools}</div>,
              shell.controls,
            )}
          <div className="field-context">
            <span>
              <LandMap />
              {title}
            </span>
          </div>
          {quick ? (
            <main className="quick-field">
              <h1>Caderno de campo</h1>
              <p>Escolha a operação para abrir o registro correspondente.</p>
              <div className="quick-actions">
                {canWrite(scope, "register") && (
                  <button onClick={() => go("Novo animal")}>
                    <Plus />
                    Cadastrar animais
                  </button>
                )}
                {canStore(scope, "weights") && (
                  <button onClick={() => go("Pesagens")}>
                    <Weighing />
                    Pesagens
                  </button>
                )}
                {canMove && (
                  <button
                    onClick={() => {
                      go("Movimentações");
                      setMoving(canWrite(scope, "movements"));
                    }}
                  >
                    <MoveRight />
                    Movimentações
                  </button>
                )}
                <button onClick={() => go("Rebanho")}>
                  <Cattle />
                  Consultar animais
                </button>
                {canStore(scope, "lots") && (
                  <button onClick={() => go("Lotes")}>
                    <RanchGate />
                    Lotes
                  </button>
                )}
                {session && scope.owner && (
                  <>
                    <button onClick={() => go("Propriedade")}>
                      <LandMap />
                      Propriedade
                    </button>
                    <button onClick={() => go("Equipe")}>
                      <Administration />
                      Equipe
                    </button>
                  </>
                )}
              </div>
            </main>
          ) : (
            <nav className="field-nav" aria-label="Rebanho">
              {sections.map(
                ([item, Icon, allowed, label]) =>
                  allowed && (
                    <button
                      key={item}
                      aria-pressed={activeNav === item}
                      onClick={() => go(item)}
                    >
                      <Icon />
                      {label}
                    </button>
                  ),
              )}
            </nav>
          )}
        </>
      ) : (
        <header>
          <div className="topline">
            <Brand />
            <AppearanceSettings compact />
            <span className="current-farm">
              <LandMap aria-hidden="true" />
              {title}
            </span>
            {tools}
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
      )}
      <SyncCenter
        active={center}
        close={() => setCenter(false)}
        data={data}
        scope={scope}
        timeZone={vault.timeZone}
        title={title}
        busy={busy}
        editing={editing}
        online={online}
        connected={connected}
        sync={sync}
        keep={exchange}
        demo={simulation}
        activity={activity}
        failure={failure}
        message={message}
      />
      <main hidden={quick}>
        <div
          className={page === "Lotes" ? "field-hero lot-hero" : "field-hero"}
        >
          <div>
            {page === "Lotes" && lot ? (
              <button onClick={() => returnToLots(true)}>
                <ArrowLeft />
                Todos os lotes
              </button>
            ) : memberPage && source === "Lotes" && lot ? (
              <button onClick={() => returnToLots(false)}>
                <ArrowLeft />
                Voltar ao lote
              </button>
            ) : editing || memberPage ? (
              <button
                onClick={() => {
                  go(memberPage ? source : "Rebanho");
                  if (memberPage)
                    requestAnimationFrame(() =>
                      window.scrollTo(0, scroll.current.detail),
                    );
                }}
              >
                <ArrowLeft />
                {shell
                  ? source === "Movimentações" && memberPage
                    ? "Movimentações"
                    : "Animais"
                  : "Rebanho"}
              </button>
            ) : (
              !shell && (
                <div className="eyebrow">
                  <FieldBook /> Caderno de campo
                </div>
              )
            )}
            <h1>
              {page === "Lotes" && lot ? (
                <>
                  <span className="lot-code">{lot.code}</span>
                  {lot.name}
                </>
              ) : page === "Ficha" && animal ? (
                animal.principal ? (
                  typeNames[animal.principal.kind] + " " + animal.label
                ) : (
                  "Animal " + animal.label
                )
              ) : shell && page === "Rebanho" ? (
                "Animais"
              ) : shell && page === "Indicadores" ? (
                "Visão geral do rebanho"
              ) : (
                page
              )}
            </h1>
            {page === "Rebanho" &&
              animals.some((a) => a.status === "closed") && (
                <p>
                  {integer(animals.filter((a) => a.status === "active").length)}{" "}
                  ativos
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
          {page === "Movimentações" &&
            group === undefined &&
            canWrite(scope, "movements") && (
              <button
                className={moving ? "outline" : "primary"}
                aria-expanded={moving}
                onClick={() => setMoving(!moving)}
              >
                {moving ? (
                  "Cancelar"
                ) : (
                  <>
                    <Plus /> Nova movimentação
                  </>
                )}
              </button>
            )}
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
          data-tone={
            conflicts &&
            !busy &&
            !(simulation && (page === "Lotes" || page === "Movimentações"))
              ? "danger"
              : undefined
          }
        >
          {busy ? "Aguarde…" : message}
        </p>
        {!connected && !simulation && (
          <p className="notice" data-tone="warning">
            {session
              ? "Sem conexão. Sincronize quando a rede voltar."
              : "Cópia local desbloqueada. Para sincronizar, bloqueie e entre novamente com conexão."}
          </p>
        )}
        {page === "Movimentações" && moving && canWrite(scope, "movements") && (
          <section className="sheet movement-start">
            <AnimalPicker
              animals={animals}
              identifiers={canStore(scope, "identifications")}
              value=""
              label="Selecione o animal para registrar na ficha"
              onSelect={(id) => {
                if (id) select(id, movementTab);
              }}
            />
          </section>
        )}
        {canMove &&
          page === "Movimentações" &&
          canWrite(scope, "movements") &&
          group !== undefined && (
            <div className="lot-board">
              <GroupMove
                initial={group}
                data={data}
                view={view}
                scope={scope}
                busy={busy}
                save={save}
                cancel={() => go("Movimentações")}
                timeZone={vault.timeZone}
              />
            </div>
          )}
        {canMove && (shell || page === "Movimentações") && (
          <div
            className="lot-board"
            hidden={page !== "Movimentações" || group !== undefined}
          >
            {canWrite(scope, "movements") && !moving && (
              <div className="actions">
                <button className="outline" onClick={() => startGroup("")}>
                  <ArrowRightLeft />
                  Movimentação coletiva
                </button>
              </div>
            )}
            {page === "Movimentações" && group === undefined && (
              <GroupJournal
                data={data}
                view={view}
                scope={scope}
                timeZone={vault.timeZone}
                select={select}
                demoSync={simulation?.sync}
                demoOnline={simulation?.online}
              />
            )}
            <MovementList
              view={view}
              animals={animals}
              scope={scope}
              data={data}
              select={select}
              timeZone={vault.timeZone}
            />
          </div>
        )}
        {(shell ||
          page === "Rebanho" ||
          (memberPage && source === "Rebanho") ||
          page === "Novo animal") && (
          <div className="lot-board" hidden={page !== "Rebanho"}>
            <HerdList
              weights={data.base.weights}
              timeZone={vault.timeZone}
              animals={animals}
              scope={scope}
              data={data}
              select={select}
            />
          </div>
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
            demo={!!simulation}
            key={view.weights.length}
            view={view}
            animals={animals}
            busy={busy}
            scope={scope}
            timeZone={vault.timeZone}
            pending={
              new Set(
                data.outbox
                  .filter((o) => o.kind === "weights")
                  .map((o) => o.data.id),
              )
            }
            save={save}
          />
        )}
        {editing && (
          <AnimalForm
            demo={!!simulation}
            animal={page === "Editar ficha" ? animal : undefined}
            animals={animals}
            save={save}
            busy={busy}
            tags={canIdentify(scope)}
            reserved={
              canIdentify(scope)
                ? new Set(view.tags.map((t) => t.value))
                : undefined
            }
          />
        )}
        {page === "Ficha" && animal && (
          <AnimalProfile
            data={data}
            demo={!!simulation}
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
          (shell || page === "Lotes" || (lot && memberPage)) && (
            <div hidden={page !== "Lotes"} className="lot-board">
              <Lots
                moveGroup={startGroup}
                demoSync={simulation?.sync}
                demoOnline={simulation?.online}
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
      </main>
    </div>
  );
}
