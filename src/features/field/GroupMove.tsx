import { useMemo, useState } from "react";
import { ArrowRight, ArrowLeft, Check, ArrowRightLeft, X } from "lucide-react";
import { canStore, type Scope, type Snapshot } from "@/domain/field";
import { selectIds, type GroupPlan } from "@/domain/group";
import type { Payload } from "@/data/local/vault";
import { groupProblems, waiting } from "@/sync/group";
import { canWrite } from "@/sync/field";
import { SearchFilters } from "./SearchFilters";
import { type Save } from "./AnimalForm";
import { LotCreate } from "./LotCreate";
import { date, sexName, ageText, options } from "./herd";
import { lotLabels, kg, heads } from "./fieldFormat";
import { lotClock } from "./LotManagement";
import { weightIndex, weightSummary } from "./lotIndicators";
import {
  emptyFilter,
  filterProblem,
  headcounts,
  makePlan,
  matches,
  originOf,
  selectableRows,
  unassigned,
  type Filter,
} from "./groupSelection";
import "./groups.css";

type Props = {
  scope: Scope;
  data: Payload;
  view: Snapshot;
  initial: string;
  busy: boolean;
  timeZone?: string;
  save: Save;
  cancel: () => void;
};
type Review = { plan: GroupPlan; at: string; revision: string };

export function GroupMove({
  data,
  view,
  scope,
  initial,
  busy,
  save,
  cancel,
  timeZone,
}: Props) {
  const [sources, setSources] = useState<string[]>(initial ? [initial] : []);
  const [picked, setPicked] = useState(new Set<string>());
  const [step, setStep] = useState(1);
  const [f, filter] = useState(emptyFilter);
  const [limit, more] = useState(50);
  const [dest, setDest] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [when, setWhen] = useState("");
  const [review, setReview] = useState<Review>();
  const [issue, setIssue] = useState("");
  const [only, setOnly] = useState(false);
  const [confirmed, confirm] = useState(false);
  const rows = useMemo(
    () => selectableRows(data.base, scope),
    [data.base, scope],
  );
  const waits = useMemo(() => waiting(data), [data]);
  const totals = headcounts(rows);
  const origins = new Set(sources);
  const pool = rows.filter(({ a }) => origins.has(originOf(a)));
  const selected = rows.filter(({ a }) => picked.has(a.id));
  const chosen = headcounts(selected);
  const identifiers = canStore(scope, "identifications");
  const weights = canStore(scope, "weights");
  const lot = lotLabels(view.lots);
  const label = (key: string) => lot(key === unassigned ? null : key);
  const error = filterProblem(f);
  const visible = error
    ? []
    : pool.filter((r) => matches(r, f) && (!only || picked.has(r.a.id)));
  const hidden =
    selected.length - visible.filter((r) => picked.has(r.a.id)).length;
  const factors = Object.entries(f).filter(
    ([k, v]) => k !== "query" && v,
  ).length;
  const { stamp, label: zone } = lotClock(timeZone);
  const problems =
    review && step === 3
      ? data.base.seq !== review.revision
        ? ["A cópia foi atualizada. Confira novamente os animais."]
        : groupProblems(data, review.plan, review.at)
      : [];
  const issueLabels = new Map(rows.map(({ a }) => [a.id, a.label]));
  const stats =
    weights && review && step === 3
      ? weightSummary(
          selected.map((r) => r.a),
          weightIndex(data.base.weights, Date.parse(review.at)),
        )
      : null;
  function go(n: number) {
    setStep(n);
    setIssue("");
    confirm(false);
    window.scrollTo(0, 0);
  }
  function update(k: keyof Filter, v: string) {
    filter({ ...f, [k]: v });
    more(50);
  }
  function clear() {
    filter(emptyFilter);
    setOnly(false);
    more(50);
  }
  function choose(items: typeof pool, mode: "replace" | "add" | "remove") {
    setPicked(
      selectIds(
        picked,
        items.map((r) => r.a.id),
        mode,
      ),
    );
    setIssue("");
  }
  function check() {
    if (!selected.length || selected.length !== picked.size) {
      setIssue("Revise a seleção dos animais.");
      return;
    }
    const target = view.lots.find((l) => l.id === dest);
    if (dest !== unassigned && !target) {
      setIssue("Escolha um destino ativo.");
      return;
    }
    if (!reason.trim()) {
      setIssue("Informe o motivo.");
      return;
    }
    const now = new Date();
    const time = when ? new Date(when) : now;
    if (!Number.isFinite(time.getTime()) || time > now) {
      setIssue("Confira a data efetiva. Não use uma data futura.");
      return;
    }
    setReview({
      plan: makePlan(rows, selected, target ?? null, reason, notes),
      at: time.toISOString(),
      revision: data.base.seq,
    });
    go(3);
  }
  const sourceKeys = [
    ...data.base.lots.filter((l) => l.active).map((l) => l.id),
    unassigned,
  ].filter((key) => totals.has(key));
  const selectFilter = (key: keyof Filter, text: string, values: string[]) => (
    <label>
      {text}
      <select value={f[key]} onChange={(e) => update(key, e.target.value)}>
        <option value="">Todos</option>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const bound = (key: keyof Filter, title: string) => (
    <label>
      {title}
      <input
        inputMode={key.endsWith("Age") ? "numeric" : "decimal"}
        value={f[key]}
        onChange={(e) => update(key, e.target.value)}
        maxLength={12}
      />
    </label>
  );
  return (
    <section className="sheet group-work" aria-label="Movimentação coletiva">
      <div className="group-top">
        <h2>
          <ArrowRightLeft />
          Movimentação coletiva
        </h2>
        <button
          onClick={cancel}
          disabled={busy}
          aria-label="Cancelar movimentação coletiva"
        >
          <X />
          Cancelar
        </button>
      </div>
      <ol className="group-steps">
        {["Animais", "Destino", "Conferência"].map((title, i) => (
          <li key={title} aria-current={step === i + 1 ? "step" : undefined}>
            <span>{i + 1}</span>
            {title}
          </li>
        ))}
      </ol>
      {step === 1 && (
        <>
          <div className="group-source">
            <label>
              {sources.length ? "Adicionar origem" : "Lote de origem"}
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) {
                    setSources([...sources, e.target.value]);
                    setDest("");
                    clear();
                  }
                }}
              >
                <option value="">
                  {sources.length
                    ? "Unir com outro lote"
                    : "Selecione a origem"}
                </option>
                {sourceKeys
                  .filter((id) => !origins.has(id))
                  .map((key) => (
                    <option value={key} key={key}>
                      {label(key)} · {heads(totals.get(key)!)}
                    </option>
                  ))}
              </select>
            </label>
            <div className="actions">
              {sources.map((key) => (
                <button
                  className="outline"
                  key={key}
                  aria-label={"Remover origem " + label(key)}
                  onClick={() => {
                    setSources(sources.filter((s) => s !== key));
                    choose(
                      pool.filter((r) => originOf(r.a) === key),
                      "remove",
                    );
                    clear();
                  }}
                >
                  {label(key)} · {totals.get(key) ?? 0}
                  <X />
                </button>
              ))}
            </div>
          </div>
          {!sources.length ? (
            <p className="notice">
              {sourceKeys.length
                ? "Escolha uma origem. Para unir lotes, adicione as demais origens antes de selecionar os animais."
                : "Sem animais ativos na cópia confirmada."}
            </p>
          ) : (
            <>
              <SearchFilters
                label="Pesquisar na seleção"
                placeholder={
                  identifiers ? "Código, brinco ou RFID" : "Código permanente"
                }
                search={f.query}
                onSearch={(v) => update("query", v)}
                count={factors}
              >
                <label>
                  Sexo
                  <select
                    value={f.sex}
                    onChange={(e) => update("sex", e.target.value)}
                  >
                    <option value="">Todos</option>
                    <option value="F">Fêmea</option>
                    <option value="M">Macho</option>
                  </select>
                </label>
                {selectFilter(
                  "category",
                  "Categoria",
                  options(
                    pool.map((r) => r.a.record?.category ?? "Sem categoria"),
                  ),
                )}
                {selectFilter(
                  "phase",
                  "Fase produtiva",
                  options(
                    pool.map((r) => r.a.record?.phase ?? "Sem informação"),
                  ),
                )}
                {bound("minAge", "Idade mínima (meses)")}
                {bound("maxAge", "Idade máxima (meses)")}
                <label>
                  Dados ausentes
                  <select
                    value={f.missing}
                    onChange={(e) => update("missing", e.target.value)}
                  >
                    <option value="">Todos</option>
                    <option value="age">Idade desconhecida</option>
                    {weights && <option value="weight">Sem peso válido</option>}
                  </select>
                </label>
                {weights && (
                  <>
                    {bound("minWeight", "Peso mínimo (kg)")}
                    {bound("maxWeight", "Peso máximo (kg)")}
                  </>
                )}
              </SearchFilters>
              <div className="lot-caption">
                <small>
                  {visible.length} de {heads(pool.length)} · base confirmada
                </small>
                {!!(factors || f.query || only) && (
                  <button onClick={clear}>Limpar filtros</button>
                )}
              </div>
              {error && <p role="alert">{error}</p>}
              <div className="actions group-controls">
                <button
                  className="outline"
                  disabled={!pool.length}
                  onClick={() => choose(pool, "replace")}
                >
                  {sources.length === 1 && sources[0] !== unassigned
                    ? "Selecionar lote inteiro"
                    : "Selecionar todos"}{" "}
                  ({pool.length})
                </button>
                <button
                  className="outline"
                  disabled={!visible.length}
                  onClick={() => choose(visible, "replace")}
                >
                  Só os resultados ({visible.length})
                </button>
                <button
                  disabled={!picked.size}
                  onClick={() => {
                    choose([], "replace");
                    setOnly(false);
                  }}
                >
                  Desmarcar todos
                </button>
              </div>
              <small>
                As duas opções substituem a seleção em todas as páginas. Marque
                linhas para ajustar o grupo.
              </small>
              <div className="group-list">
                {visible.slice(0, limit).map(({ a, weight, at }) => (
                  <label
                    key={a.id}
                    data-picked={picked.has(a.id)}
                    className="group-row"
                  >
                    <input
                      type="checkbox"
                      aria-label={"Selecionar " + a.label}
                      checked={picked.has(a.id)}
                      onChange={(e) =>
                        setPicked(
                          selectIds(
                            picked,
                            [a.id],
                            e.target.checked ? "add" : "remove",
                          ),
                        )
                      }
                    />
                    <span>
                      <b>{a.label}</b>
                      <small>
                        {a.lot?.code ?? "Sem lote"} · {sexName(a.sex)} ·{" "}
                        {ageText(a)}
                      </small>
                      {waits.has(a.id) && (
                        <strong className="group-hold">
                          Pendência ou conflito
                        </strong>
                      )}
                      {f.query &&
                        !a.label
                          .toLowerCase()
                          .includes(f.query.toLowerCase().trim()) && (
                          <small>
                            {a.id.includes(f.query.toLowerCase().trim())
                              ? a.id
                              : "Outra identificação · " + f.query}
                          </small>
                        )}
                    </span>
                    <span>
                      {a.record?.category ?? "Sem categoria"}
                      <small>{a.record?.phase ?? "Fase não informada"}</small>
                    </span>
                    {weights && (
                      <span>
                        {weight !== null ? kg(weight) + " kg" : "Sem peso"}
                        <small>
                          {at ? date(new Date(at).toISOString()) : "—"}
                        </small>
                      </span>
                    )}
                  </label>
                ))}
                {!visible.length && (
                  <p className="notice">Nenhum animal corresponde à seleção.</p>
                )}
                {visible.length > limit && (
                  <button className="outline" onClick={() => more(limit + 50)}>
                    Ver mais animais
                  </button>
                )}
              </div>
              <div className="group-foot">
                <div aria-live="polite">
                  <b>{picked.size} selecionados</b>
                  {hidden > 0 && <small>{hidden} fora do filtro</small>}
                </div>
                <button
                  onClick={() => {
                    filter(emptyFilter);
                    more(50);
                    setOnly(!only);
                  }}
                  disabled={!only && !picked.size}
                >
                  {only ? "Ver todos" : "Ver seleção"}
                </button>
                <button
                  className="primary"
                  disabled={busy || !picked.size || !!error}
                  onClick={() => go(2)}
                >
                  Continuar
                  <ArrowRight />
                </button>
              </div>
            </>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <div className="lot-pair">
            {[...chosen].map(([id, n]) => (
              <div key={id}>
                <small>{label(id)}</small>
                <b>
                  {heads(n)} de {totals.get(id)}
                </b>
              </div>
            ))}
          </div>
          <label>
            Destino
            <select value={dest} onChange={(e) => setDest(e.target.value)}>
              <option value="">Escolha o destino</option>
              {view.lots
                .filter(
                  (l) =>
                    l.active &&
                    !chosen.has(l.id) &&
                    (!waits.has(l.id) || !l.version),
                )
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {lot(l.id)}
                    {!l.version ? " · cadastro pendente" : ""}
                  </option>
                ))}
              {!chosen.has(unassigned) && (
                <option value={unassigned}>Sem lote · retirar da origem</option>
              )}
            </select>
          </label>
          {canWrite(scope, "lots") && (
            <LotCreate total={view.lots.length} busy={busy} save={save} />
          )}
          {dest &&
            dest !== unassigned &&
            !data.base.lots.some((l) => l.id === dest) && (
              <p className="notice">
                O novo lote precisa ser confirmado primeiro. Se o cadastro
                falhar, o grupo inteiro ficará em revisão.
              </p>
            )}
          <label>
            Data efetiva
            <input
              type="datetime-local"
              step="1"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
            <small>
              {when
                ? "Horário do aparelho. Confira o fuso no resumo."
                : "Em branco, será usado o instante da conferência."}
            </small>
          </label>
          <label>
            Motivo
            <input
              required
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Informe o motivo da movimentação"
            />
          </label>
          <label>
            Observações (opcional)
            <textarea
              rows={2}
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          {issue && (
            <p className="notice" role="alert">
              {issue}
            </p>
          )}
          <div className="actions">
            <button className="outline" onClick={() => go(1)}>
              <ArrowLeft />
              Revisar seleção
            </button>
            <button className="primary" disabled={busy} onClick={check}>
              Conferir movimentação
              <ArrowRight />
            </button>
          </div>
        </>
      )}
      {step === 3 && review && (
        <>
          <div className="group-impact">
            <div>
              <small>Selecionados</small>
              <strong>{heads(selected.length)}</strong>
            </div>
            {stats ? (
              <>
                <div>
                  <small>Peso médio</small>
                  <strong>
                    {stats.averageKg === null
                      ? "—"
                      : kg(stats.averageKg) + " kg"}
                  </strong>
                </div>
                <div>
                  <small>Cobertura de peso</small>
                  <strong>
                    {stats.weighed} de {selected.length}
                  </strong>
                </div>
              </>
            ) : (
              <div>Sem acesso às pesagens</div>
            )}
          </div>
          {stats && (
            <small>
              {stats.weighed
                ? "Últimos pesos válidos até a data efetiva · " +
                  date(stats.oldest) +
                  (stats.latest !== stats.oldest
                    ? " a " + date(stats.latest)
                    : "") +
                  " (UTC)"
                : "Sem pesagens válidas até a data efetiva."}
            </small>
          )}
          <dl className="facts group-totals">
            {[...chosen].map(([id, n]) => (
              <div key={id}>
                <dt>Origem · {label(id)}</dt>
                <dd>
                  {totals.get(id)} − {n} = {totals.get(id)! - n} na origem
                </dd>
              </div>
            ))}
            <div>
              <dt>Destino · {label(dest)}</dt>
              <dd>
                {totals.get(dest) ?? 0} + {selected.length} ={" "}
                {(totals.get(dest) ?? 0) + selected.length} previstos
              </dd>
            </div>
            <div>
              <dt>Data efetiva · {zone}</dt>
              <dd>{stamp(review.at)}</dd>
            </div>
            <div>
              <dt>Motivo</dt>
              <dd>{review.plan.reason}</dd>
            </div>
            {review.plan.notes && (
              <div>
                <dt>Observações</dt>
                <dd>{review.plan.notes}</dd>
              </div>
            )}
          </dl>
          <h3>Animais selecionados ({selected.length})</h3>
          <div className="group-list">
            {selected.map(({ a }) => (
              <div key={a.id} className="group-person">
                <b>
                  {a.label} · {label(originOf(a))}
                </b>
                <small>{a.id}</small>
              </div>
            ))}
          </div>
          {problems.length ? (
            <div
              role="alert"
              className="notice group-errors"
              data-tone="warning"
            >
              <b>Revise os impedimentos</b>
              {problems.map((t) => (
                <div key={t}>
                  {issueLabels.has(t.slice(0, 36))
                    ? issueLabels.get(t.slice(0, 36)) + t.slice(36)
                    : t}
                </div>
              ))}
            </div>
          ) : (
            <>
              <p className="notice">
                Previsão sobre a base confirmada, sem outras pendências. A
                sincronização confirma o grupo inteiro ou mantém todos na
                origem. Os lotes permanecerão abertos.
              </p>
              <label className="group-accept">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => confirm(e.target.checked)}
                />
                Conferi os animais, o destino e a data efetiva.
              </label>
            </>
          )}
          <div className="actions">
            <button className="outline" disabled={busy} onClick={() => go(1)}>
              Revisar seleção
            </button>
            <button className="outline" disabled={busy} onClick={() => go(2)}>
              Alterar dados
            </button>
            <button
              className="primary"
              disabled={busy || !confirmed || !!problems.length}
              onClick={() =>
                save([{ kind: "group_move", plan: review.plan, at: review.at }])
              }
            >
              <Check />
              Confirmar movimentação
            </button>
          </div>
        </>
      )}
    </section>
  );
}
