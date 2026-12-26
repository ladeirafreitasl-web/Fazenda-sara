import { useMemo, useRef, useState } from "react";
import { ChevronRight, CloudUpload } from "lucide-react";
import { SearchFilters } from "./SearchFilters";
import { integer, kg, heads } from "./fieldFormat";
import { validReadings, weightIndex } from "./lotIndicators";
import { date, options, sexName, type Animal } from "./herd";
import { canStore, type Scope, type Snapshot } from "../../domain/field";
import type { Payload } from "../../data/local/vault";
import { target } from "../../sync/field";

const collator = new Intl.Collator("pt-BR", { numeric: true });
const pageSize = 50;
const blank = {
  sex: "",
  breed: "",
  category: "",
  phase: "",
  age: "",
  lot: "",
  status: "",
};
const ageGroups = [
  "Até 12 meses",
  "13 a 24 meses",
  "25 a 36 meses",
  "Acima de 36 meses",
  "Sem nascimento",
];
function age(m: number | null) {
  return ageGroups[
    m === null ? 4 : m <= 12 ? 0 : m <= 24 ? 1 : m <= 36 ? 2 : 3
  ];
}
export function HerdList({
  animals,
  scope,
  data,
  select,
  lotWeights,
}: {
  animals: Animal[];
  scope: Scope;
  data: Payload;
  select: (id: string) => void;
  lotWeights?: Snapshot["weights"];
}) {
  const [search, setSearch] = useState("");
  const inLot = !!lotWeights;
  const allowWeights = canStore(scope, "weights");
  const index = useMemo(
    () => (allowWeights && lotWeights ? weightIndex(lotWeights) : null),
    [allowWeights, lotWeights],
  );
  const ledger = useRef<HTMLElement>(null);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState(blank);
  const [limit, setLimit] = useState(50);
  const pending = new Set(data.outbox.map(target));
  const conflicts = new Set(data.conflicts.map((c) => target(c.command)));
  const lots = canStore(scope, "lots") && canStore(scope, "movements");
  const identifiers = canStore(scope, "identifications");
  const count = Object.values(filter).filter(Boolean).length;
  const choices = useMemo(
    () => ({
      breed: options(animals.map((a) => a.record?.breed)),
      category: options(
        animals.map((a) => a.record?.category ?? "Sem categoria"),
      ),
      phase: options(animals.map((a) => a.record?.phase ?? "Sem informação")),
      lot:
        !inLot && lots
          ? options(animals.map((a) => a.lot?.code ?? "Sem lote"))
          : [],
    }),
    [animals, inLot, lots],
  );
  const term = search.toLowerCase().trim();
  const ordered = useMemo(
    () =>
      [...animals].sort((a, b) =>
        collator.compare(
          identifiers ? a.label : a.id,
          identifiers ? b.label : b.id,
        ),
      ),
    [animals, identifiers],
  );
  const filtered = ordered.filter(
    (a) =>
      (identifiers ? a.search : a.id).includes(term) &&
      (!filter.sex || sexName(a.sex) === filter.sex) &&
      (!filter.breed || a.record?.breed === filter.breed) &&
      (!filter.category ||
        (a.record?.category ?? "Sem categoria") === filter.category) &&
      (!filter.phase ||
        (a.record?.phase ?? "Sem informação") === filter.phase) &&
      (!filter.age || age(a.months) === filter.age) &&
      (!filter.lot || (a.lot?.code ?? "Sem lote") === filter.lot) &&
      (!filter.status ||
        (a.status === "active" ? "Ativo" : "Encerrado") === filter.status),
  );
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const active = Math.min(page, lastPage);
  const start = active * pageSize;
  const end = inLot ? start + pageSize : limit;
  function navigate(to: number) {
    setPage(to);
    ledger.current?.scrollIntoView?.({ block: "start" });
  }
  const pagination = inLot && lastPage > 0 && (
    <div className="member-pages">
      <button
        className="outline"
        disabled={!active}
        onClick={() => navigate(active - 1)}
      >
        Anterior
      </button>
      <small aria-live="polite">
        {integer(start + 1)}–{integer(Math.min(end, filtered.length))} de{" "}
        {integer(filtered.length)}
      </small>
      <button
        className="outline"
        disabled={active === lastPage}
        onClick={() => navigate(active + 1)}
      >
        Próxima
      </button>
    </div>
  );
  function field(key: keyof typeof blank, label: string, choices: string[]) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={filter[key]}
          onChange={(e) => {
            setPage(0);
            setFilter({ ...filter, [key]: e.target.value });
          }}
        >
          <option value="">Todos</option>
          {choices.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <section
      ref={ledger}
      className={inLot ? "sheet ledger lot-members" : "sheet ledger"}
    >
      <SearchFilters
        label="Buscar animal"
        search={search}
        onSearch={(v) => {
          setPage(0);
          setSearch(v);
        }}
        placeholder={
          identifiers ? "Brinco, chip ou código" : "Código permanente"
        }
        count={count}
      >
        {field("sex", "Sexo", ["Fêmea", "Macho"])}
        {field("breed", "Raça", choices.breed)}
        {field("category", "Categoria", choices.category)}
        {field("phase", "Fase produtiva", choices.phase)}
        {field("age", "Idade", ageGroups)}
        {!inLot && lots && field("lot", "Lote", choices.lot)}
        {!inLot && field("status", "Situação", ["Ativo", "Encerrado"])}
      </SearchFilters>
      <div
        className={
          inLot ? "lot-caption" : "flex items-center justify-between gap-2"
        }
      >
        <h2>{heads(filtered.length)}</h2>
        {(count > 0 || search) && (
          <button
            onClick={() => {
              setSearch("");
              setFilter(blank);
              setPage(0);
            }}
          >
            Limpar busca e filtros
          </button>
        )}
      </div>
      {!filtered.length && (
        <p className="notice">
          {animals.length
            ? "Nenhum animal corresponde à busca."
            : inLot
              ? "Nenhum animal neste lote."
              : "Ainda não há animais nesta cópia."}
        </p>
      )}
      {pagination}
      {filtered.length > 0 && (
        <div className="herd-row column-head" aria-hidden="true">
          <span>Identificação</span>
          <span>Categoria e fase</span>
          <span>Sexo e idade</span>
          {inLot ? (
            <span>Último peso</span>
          ) : (
            <>
              <span>Lote</span>
              <span>Situação</span>
            </>
          )}
        </div>
      )}
      <div>
        {filtered.slice(start, end).map((a) => {
          const reading = index && validReadings(index.get(a.id))[0]?.[1];
          return (
            <button
              className="herd-row"
              key={a.id}
              onClick={() => select(a.id)}
            >
              <span className="row-id">
                <b>{identifiers ? a.label : a.id.slice(0, 8).toUpperCase()}</b>
                <small>{a.record?.breed ?? "Raça não informada"}</small>
              </span>
              <span className="member-category">
                {a.record?.category ?? "Sem categoria"}
                <small>{a.record?.phase ?? "Fase não informada"}</small>
              </span>
              <span className="member-sex">
                {sexName(a.sex)}
                <small>
                  {a.months === null
                    ? "Idade desconhecida"
                    : a.months === 1
                      ? "1 mês"
                      : a.months + " meses"}
                </small>
              </span>
              {inLot ? (
                <span className="member-weight">
                  {!index ? (
                    "Sem acesso"
                  ) : reading && reading.grams !== null ? (
                    <>
                      <b>{kg(reading.grams / 1000)} kg</b>
                      <small>{date(new Date(reading.at).toISOString())}</small>
                    </>
                  ) : (
                    "Sem peso"
                  )}
                </span>
              ) : (
                <span>{lots ? (a.lot?.name ?? "Sem lote") : "Sem acesso"}</span>
              )}
              <span className="row-state">
                {inLot ? (
                  <span className="member-link">
                    Ficha <ChevronRight aria-hidden="true" />
                  </span>
                ) : (
                  <span
                    className={a.status === "active" ? "pill" : "pill closed"}
                  >
                    {a.status === "active" ? "Ativo" : "Encerrado"}
                  </span>
                )}
                {conflicts.has(a.id) ? (
                  <small data-tone="danger">Em conflito</small>
                ) : (
                  pending.has(a.id) && (
                    <small data-tone="warning">
                      <CloudUpload />
                      Pendente
                    </small>
                  )
                )}
              </span>
              {!inLot && <ChevronRight />}
            </button>
          );
        })}
      </div>
      {pagination}
      {!inLot && limit < filtered.length && (
        <button className="outline" onClick={() => setLimit(limit + 50)}>
          Ver mais animais
        </button>
      )}
    </section>
  );
}
