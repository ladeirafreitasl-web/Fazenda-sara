import { movementTab } from "./profileSections";
import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowRight,
  ChevronRight,
} from "lucide-react";
import type { Payload } from "../../data/local/vault";
import { canStore, type Scope, type Snapshot } from "../../domain/field";
import { date, type Animal } from "./herd";
import { integer, lotLabels, movementClock } from "./fieldFormat";
import { SearchFilters } from "./SearchFilters";
import type { Lot } from "./lotIndicators";

const blank = { from: "", to: "", direction: "", query: "" };

export function MovementList({
  current,
  view,
  animals,
  scope,
  data,
  select,
  timeZone,
}: {
  current?: Lot;
  view: Snapshot;
  animals: Animal[];
  scope: Scope;
  data: Payload;
  select: (id: string, tab: number) => void;
  timeZone?: string;
}) {
  const [filter, setFilter] = useState(blank);
  const [limit, setLimit] = useState(40);
  function change(update: Partial<typeof blank>) {
    setFilter({ ...filter, ...update });
    setLimit(40);
  }
  const { from, to, direction, query } = filter;
  const invalid = from && to && from > to;
  const term = query.trim().toLowerCase();
  const clock = useMemo(() => movementClock(timeZone), [timeZone]);
  const identifiers = canStore(scope, "identifications");
  const byId = useMemo(() => new Map(animals.map((a) => [a.id, a])), [animals]);
  const label = useMemo(() => lotLabels(view.lots), [view.lots]);
  const pending = useMemo(
    () =>
      new Set(
        data.outbox
          .filter((op) => op.kind === "movements")
          .map((op) => op.data.id),
      ),
    [data.outbox],
  );
  const history = useMemo(
    () =>
      view.moves
        .filter(
          (m) =>
            !current ||
            m.from_lot_id === current.id ||
            m.to_lot_id === current.id,
        )
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
        .map((move) => ({
          move,
          day: clock.day(move.at),
          type: current
            ? move.to_lot_id === current.id
              ? "Entrada"
              : "Saída"
            : !move.from_lot_id
              ? "Entrada"
              : !move.to_lot_id
                ? "Saída"
                : "Transferência",
        })),
    [view.moves, current, clock],
  );
  const collective = new Set(view.groups?.map((g) => g.id));
  const filtered = history.filter(({ day, type, move }) => {
    const animal = byId.get(move.animal_id);
    return (
      (!from || day >= from) &&
      (!to || day <= to) &&
      (!direction || type === direction) &&
      (identifiers && animal ? animal.search : move.animal_id).includes(term)
    );
  });
  const groups = new Map<string, typeof history>();
  for (const row of filtered.slice(0, limit)) {
    const rows = groups.get(row.day) ?? [];
    rows.push(row);
    groups.set(row.day, rows);
  }
  const count = [from, to, direction].filter(Boolean).length;
  return (
    <section
      className="sheet lot-history"
      aria-label="Histórico de movimentações"
    >
      <SearchFilters
        label="Buscar animal nas movimentações"
        placeholder={
          identifiers ? "Brinco, chip ou código" : "Código permanente"
        }
        search={query}
        onSearch={(query) => change({ query })}
        count={count}
      >
        <label>
          De
          <input
            type="date"
            value={from}
            onChange={(e) => change({ from: e.target.value })}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={to}
            onChange={(e) => change({ to: e.target.value })}
          />
        </label>
        <label>
          Tipo de movimentação
          <select
            value={direction}
            onChange={(e) => change({ direction: e.target.value })}
          >
            <option value="">Todos</option>
            <option>Entrada</option>
            <option>Saída</option>
            {!current && <option>Transferência</option>}
          </select>
        </label>
      </SearchFilters>
      <div className="lot-caption">
        <small aria-live="polite">
          {filtered.length === 1
            ? "1 registro"
            : integer(filtered.length) + " registros"}{" "}
          · <span>{clock.label}</span>
        </small>
        {!!(count || query) && (
          <button onClick={() => change(blank)}>Limpar filtros</button>
        )}
      </div>
      {invalid ? (
        <p role="alert">A data inicial deve ser anterior ou igual à final.</p>
      ) : !filtered.length ? (
        <p className="notice">
          {history.length
            ? "Nenhuma movimentação corresponde aos filtros."
            : "Nenhuma movimentação registrada."}
        </p>
      ) : (
        [...groups].map(([day, rows]) => (
          <section className="move-group" key={day}>
            <h3>
              <time dateTime={day}>{date(day)}</time>
            </h3>
            {rows.map(({ move: m, type }) => {
              const a = byId.get(m.animal_id);
              const entry = type === "Entrada";
              const Icon = entry
                ? ArrowDownLeft
                : type === "Saída"
                  ? ArrowUpRight
                  : ArrowRight;
              return (
                <button
                  key={m.id + m.animal_id}
                  className="lot-move"
                  disabled={!a}
                  title={"Movimentação " + m.id + " · " + m.at}
                  onClick={() => select(m.animal_id, movementTab)}
                >
                  <span>
                    <b>
                      {a && identifiers
                        ? a.label
                        : m.animal_id.slice(0, 8).toUpperCase()}
                    </b>
                    <small>
                      <time dateTime={m.at}>{clock.time(m.at)}</time>
                      {!a && " · Ficha indisponível"}
                    </small>
                  </span>
                  <span>
                    <strong className={entry ? "incoming" : "outgoing"}>
                      <Icon aria-hidden="true" />
                      {type}
                      {pending.has(m.id) ? " · Pendente" : ""}
                    </strong>
                    <span className="lot-route">
                      <span>{label(m.from_lot_id)}</span>
                      <ArrowRight aria-label="para" />
                      <span>{label(m.to_lot_id)}</span>
                    </span>
                  </span>
                  <span>
                    {m.reason}
                    {collective.has(m.id) && (
                      <small>Coletiva · {m.id.slice(0, 8)}</small>
                    )}
                  </span>
                  <ChevronRight aria-hidden="true" />
                </button>
              );
            })}
          </section>
        ))
      )}
      {filtered.length > limit && (
        <button className="outline" onClick={() => setLimit(limit + 40)}>
          Ver mais movimentações
        </button>
      )}
    </section>
  );
}
