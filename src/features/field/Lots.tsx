import { useMemo, useState } from "react";
import { ArrowRight, ChevronRight, Plus, Search } from "lucide-react";
import { Cattle, LandMap, Weighing } from "@/components/FarmIcons";
import type { Payload } from "../../data/local/vault";
import {
  canStore,
  phases,
  type Scope,
  type Snapshot,
} from "../../domain/field";
import { canWrite } from "../../sync/field";
import type { Save } from "./AnimalForm";
import { date, type Animal } from "./herd";
import { HerdList } from "./HerdList";
import { lotReport, type Lot, type LotSummary } from "./lotIndicators";
import "./lots.css";

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const gain = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const percent = new Intl.NumberFormat("pt-BR", {
  style: "percent",
  maximumFractionDigits: 1,
});
const heads = (n: number) =>
  n === 1 ? "1 animal" : number.format(n) + " animais";
const kg = (value: number | null) =>
  value === null ? "—" : number.format(value);
const tabs = ["Visão geral", "Animais", "Movimentações"] as const;

function LotStatus({ lot }: { lot: Lot }) {
  return (
    <span className={lot.active ? "pill" : "pill closed"}>
      {lot.active ? "Ativo" : "Encerrado"}
    </span>
  );
}

function Breakdown({
  title,
  rows,
  total,
}: {
  title: string;
  rows: [string, number][];
  total: number;
}) {
  return (
    <section className="lot-breakdown">
      <h3>{title}</h3>
      {rows.map(([label, n]) => (
        <div
          key={label}
          data-group={title === "Fase produtiva" ? label : undefined}
        >
          <span>{label}</span>
          <span className="lot-line" aria-hidden="true">
            <i style={{ width: (n / total) * 100 + "%" }} />
          </span>
          <strong>{n}</strong>
          <small>{percent.format(n / total)}</small>
        </div>
      ))}
    </section>
  );
}

function Overview({ summary }: { summary: LotSummary }) {
  const { size, weights: w } = summary;
  if (!size)
    return (
      <p className="notice">
        Nenhum animal confirmado neste lote. Os indicadores dependem da
        composição do lote.
      </p>
    );
  const coverage = w ? percent.format(w.weighed / size) : "";
  return (
    <>
      <dl className="lot-totals">
        <div>
          <dt>
            <Cattle /> Animais
          </dt>
          <dd>{number.format(size)}</dd>
          <dd>
            <small>{summary.phase}</small>
          </dd>
        </div>
        {w ? (
          <>
            <div>
              <dt>Peso médio</dt>
              <dd>
                {kg(w.averageKg)} {w.weighed > 0 && <span>kg</span>}
              </dd>
              <dd>
                <small>
                  {w.weighed} de {heads(size)}
                </small>
              </dd>
            </div>
            <div>
              <dt>Peso vivo estimado</dt>
              <dd>
                {kg(w.estimatedKg)} {w.estimatedKg !== null && <span>kg</span>}
              </dd>
              <dd>
                <small>
                  {w.estimatedKg === null
                    ? "Exige 100% de cobertura"
                    : "Soma dos últimos pesos"}
                </small>
              </dd>
            </div>
            <div>
              <dt>GMD médio</dt>
              <dd>
                {w.gainKgDay === null ? "—" : gain.format(w.gainKgDay)}{" "}
                {w.pairs > 0 && <span>kg/dia</span>}
              </dd>
              <dd>
                <small>
                  {w.pairs} de {heads(size)}
                </small>
              </dd>
            </div>
          </>
        ) : (
          <div className="lot-denied">
            <dt>Indicadores de pesagem</dt>
            <dd>Sem acesso</dd>
          </div>
        )}
      </dl>
      <div className="lot-overview">
        <section className="sheet">
          <h2>Composição do lote</h2>
          <Breakdown
            title="Fase produtiva"
            rows={summary.byPhase}
            total={size}
          />
          <Breakdown title="Sexo" rows={summary.bySex} total={size} />
          <Breakdown title="Categoria" rows={summary.byCategory} total={size} />
        </section>
        <aside className="sheet">
          <h2>
            <Weighing /> Pesagens
          </h2>
          {w ? (
            <>
              <div className="lot-coverage">
                <div>
                  <span>Cobertura</span>
                  <b>{coverage}</b>
                </div>
                <span className="lot-line" aria-hidden="true">
                  <i style={{ width: (w.weighed / size) * 100 + "%" }} />
                </span>
              </div>
              <dl className="lot-facts">
                <div>
                  <dt>Com peso válido</dt>
                  <dd>{heads(w.weighed)}</dd>
                </div>
                <div>
                  <dt>Sem pesagem válida</dt>
                  <dd>{heads(w.missing)}</dd>
                </div>
                <div>
                  <dt>Última pesagem</dt>
                  <dd>{w.latest ? date(w.latest) : "Indisponível"}</dd>
                </div>
                {w.oldest && w.oldest !== w.latest && (
                  <div>
                    <dt>Peso atual mais antigo</dt>
                    <dd>{date(w.oldest)}</dd>
                  </div>
                )}
              </dl>
              {!w.pairs && (
                <small>
                  O ganho médio diário (GMD) requer duas datas de pesagem por
                  animal.
                </small>
              )}
              <details className="lot-notes">
                <summary>Como são feitos os cálculos?</summary>
                <ul>
                  <li>
                    Usamos o último peso válido de cada integrante, inclusive
                    anterior à entrada no lote. Sem prazo de validade. Animais
                    sem peso não entram na média.
                  </li>
                  <li>
                    O peso vivo total é uma estimativa pela soma desses pesos,
                    disponível só com cobertura completa. As datas podem variar.
                  </li>
                  <li>
                    O ganho médio diário (GMD) é a média dos ganhos individuais.
                    Dividimos a diferença entre os dois últimos pesos em dias
                    distintos pelos dias decorridos. Usamos a última leitura de
                    cada dia UTC.
                  </li>
                </ul>
              </details>
            </>
          ) : (
            <p>
              Para consultar pesos e ganhos, é preciso ter permissão de leitura
              e uso offline de pesagens.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}

interface Props {
  data: Payload;
  view: Snapshot;
  animals: Animal[];
  scope: Scope;
  current?: Lot;
  open: (id: string) => void;
  select: (id: string, tab?: number) => void;
  save: Save;
  busy: boolean;
}

function MovementList({
  current,
  view,
  animals,
  scope,
  data,
  select,
}: Props & { current: Lot }) {
  const [limit, setLimit] = useState(40);
  const labels = new Map(
    animals.map((a) => [
      a.id,
      canStore(scope, "identifications")
        ? a.label
        : a.id.slice(0, 8).toUpperCase(),
    ]),
  );
  const codes = new Map(view.lots.map((l) => [l.id, l.code]));
  const lotLabel = (id: string | null) =>
    id ? (codes.get(id) ?? "Lote indisponível") : "Sem lote";
  const pending = new Set(
    data.outbox.filter((op) => op.kind === "movements").map((op) => op.data.id),
  );
  const moves = view.moves
    .filter((m) => m.from_lot_id === current.id || m.to_lot_id === current.id)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <section className="sheet lot-history">
      <h2>Histórico de movimentações</h2>
      {moves.length ? (
        <div>
          {moves.slice(0, limit).map((m) => (
            <button
              key={m.id}
              disabled={!labels.has(m.animal_id)}
              onClick={() => select(m.animal_id, 7)}
            >
              <span>
                <b>{labels.get(m.animal_id) ?? "Ficha indisponível"}</b>
                <small>
                  {new Date(m.at).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: "UTC",
                  })}{" "}
                  UTC
                </small>
              </span>
              <span>
                <strong>
                  {m.to_lot_id === current.id ? "Entrada" : "Saída"}
                  {pending.has(m.id) ? " · Pendente" : ""}
                </strong>
                <span className="lot-route">
                  {lotLabel(m.from_lot_id)}
                  <ArrowRight aria-label="para" />
                  {lotLabel(m.to_lot_id)}
                </span>
              </span>
              <span>{m.reason}</span>
              <ChevronRight aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        <p>Nenhuma movimentação registrada.</p>
      )}
      {moves.length > limit && (
        <button className="outline" onClick={() => setLimit(limit + 40)}>
          Ver mais movimentações
        </button>
      )}
    </section>
  );
}

function Directory({
  view,
  scope,
  busy,
  save,
  open,
  data,
  report,
}: Props & { report: ReturnType<typeof lotReport> }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [phase, setPhase] = useState("");
  const [limit, setLimit] = useState(40);
  const filtered = view.lots.filter((l) => {
    const stats = report?.lots.get(l.id);
    return (
      (!status || l.active === (status === "Ativos")) &&
      (l.code + " " + l.name)
        .toLocaleLowerCase("pt-BR")
        .includes(search.trim().toLocaleLowerCase("pt-BR")) &&
      (!phase || stats?.byPhase.some(([name]) => name === phase))
    );
  });
  const confirmed = new Set(data.base.lots.map((l) => l.id));
  return (
    <>
      <section className="sheet lot-directory">
        <div className="actions">
          <label className="finder">
            <Search />
            <input
              type="search"
              aria-label="Buscar lote"
              placeholder="Nome ou código"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Situação do lote"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Todas as situações</option>
            <option>Ativos</option>
            <option>Encerrados</option>
          </select>
          {report && (
            <select
              aria-label="Lotes com a fase"
              value={phase}
              onChange={(e) => setPhase(e.target.value)}
            >
              <option value="">Todas as fases</option>
              {[...phases, "Sem informação"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          )}
        </div>
        <div className="lot-caption">
          <small aria-live="polite">
            {filtered.length === 1 ? "1 lote" : filtered.length + " lotes"}
            {report
              ? " · " + heads(report.unassigned) + " sem lote"
              : " · Sem acesso à composição"}
          </small>
          {(search || phase || status) && (
            <button
              onClick={() => {
                setSearch("");
                setPhase("");
                setStatus("");
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
        {!filtered.length ? (
          <p className="notice">
            {view.lots.length
              ? "Nenhum lote corresponde à busca."
              : "Nenhum lote registrado."}
          </p>
        ) : (
          <div className="lot-index">
            <div className="lot-row lot-columns" aria-hidden="true">
              <span>Lote</span>
              <span>Situação</span>
              <span>Fase produtiva</span>
              <span>Animais</span>
              <span>Peso médio</span>
            </div>
            {filtered.slice(0, limit).map((l) => {
              const stats = report?.lots.get(l.id);
              const w = stats?.weights;
              return (
                <button
                  className="lot-row"
                  key={l.id}
                  onClick={() => open(l.id)}
                >
                  <span className="row-id">
                    <b>{l.name}</b>
                    <small>
                      {l.code}
                      {!confirmed.has(l.id) && " · Pendente"}
                    </small>
                  </span>
                  <LotStatus lot={l} />
                  <span className="lot-phase">{stats?.phase ?? "—"}</span>
                  <span className="lot-size">
                    {stats ? heads(stats.size) : "—"}
                  </span>
                  <span className="lot-avg">
                    {w?.averageKg != null
                      ? kg(w.averageKg) + " kg"
                      : stats && !w
                        ? "Sem acesso"
                        : "—"}
                    {w && !!stats?.size && (
                      <small>
                        {w.weighed} de {stats.size} com peso
                      </small>
                    )}
                  </span>
                  <ChevronRight aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
        {filtered.length > limit && (
          <button className="outline" onClick={() => setLimit(limit + 40)}>
            Ver mais lotes
          </button>
        )}
      </section>
      {canWrite(scope, "lots") && (
        <details
          className="sheet lot-create"
          open={!view.lots.length || undefined}
        >
          <summary>
            <Plus /> Novo lote
          </summary>
          <form
            className="actions"
            key={view.lots.length}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              save([
                {
                  kind: "lots",
                  code: String(f.get("code")).trim().toUpperCase(),
                  name: String(f.get("name")).trim(),
                },
              ]);
            }}
          >
            <label>
              Código
              <input name="code" maxLength={32} required />
            </label>
            <label className="grow">
              Nome do lote
              <input name="name" maxLength={100} required />
            </label>
            <button className="primary" disabled={busy}>
              <Plus />
              Criar lote
            </button>
          </form>
        </details>
      )}
    </>
  );
}

export function Lots(props: Props) {
  const { current, data, animals, scope, select } = props;
  const [tab, setTab] = useState<(typeof tabs)[number]>("Visão geral");
  const report = useMemo(() => lotReport(data.base, scope), [data.base, scope]);
  const stats = current && report?.lots.get(current.id);
  const members =
    current && report
      ? animals.filter((a) => a.status === "active" && a.lot?.id === current.id)
      : [];
  return (
    <>
      <div hidden={!!current} className="lot-list">
        <Directory
          {...props}
          report={report}
          open={(id) => {
            setTab("Visão geral");
            props.open(id);
          }}
        />
      </div>
      {current && (
        <>
          <div className="lot-meta">
            <LotStatus lot={current} />
            <span>
              <LandMap />
              Localização indisponível
            </span>
          </div>
          {!report ? (
            <p className="notice">
              Sem acesso às movimentações e à composição deste lote.
            </p>
          ) : (
            <>
              <nav className="lot-tabs" aria-label="Detalhes do lote">
                {tabs.map((label) => (
                  <button
                    key={label}
                    aria-pressed={tab === label}
                    onClick={() => setTab(label)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {tab === "Visão geral" &&
                (stats ? (
                  <Overview summary={stats} />
                ) : (
                  <p className="notice">
                    Lote salvo no aparelho. Os indicadores estarão disponíveis
                    após a confirmação.
                  </p>
                ))}
              {tab === "Animais" && (
                <>
                  {!!data.outbox.length && (
                    <small>
                      Relação local com alterações pendentes. A visão geral usa
                      apenas dados confirmados.
                    </small>
                  )}
                  <HerdList
                    animals={members}
                    inLot
                    scope={scope}
                    data={data}
                    select={select}
                  />
                </>
              )}
              {tab === "Movimentações" && (
                <MovementList {...props} current={current} />
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
