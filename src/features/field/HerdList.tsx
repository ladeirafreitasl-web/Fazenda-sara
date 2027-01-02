import { useMemo, useRef, useState } from "react";
import { ChevronRight, CloudUpload } from "lucide-react";
import { SearchFilters } from "./SearchFilters";
import { integer, kg, heads, movementClock } from "./fieldFormat";
import { validReadings, weightIndex } from "./lotIndicators";
import {
  ageText,
  ageReference,
  birthMode,
  birthLabels,
  date,
  options,
  sexName,
  type Animal,
} from "./herd";
import { canStore, type Scope, type Snapshot } from "../../domain/field";
import type { Payload } from "../../data/local/vault";
import { subjects } from "@/sync/group";

const collator = new Intl.Collator("pt-BR", { numeric: true });
const pageSize = 50;
const blank = {
  sex: "",
  breed: "",
  category: "",
  phase: "",
  age: "",
  birth: "",
  lot: "",
  status: "",
};
const ageGroups = [
  "Até 12 meses",
  "13 a 24 meses",
  "25 a 36 meses",
  "Acima de 36 meses",
  "Idade desconhecida",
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
  inLot = false,
  weights,
  timeZone,
}: {
  animals: Animal[];
  scope: Scope;
  data: Payload;
  select: (id: string) => void;
  inLot?: boolean;
  weights: Snapshot["weights"];
  timeZone?: string;
}) {
  const [search, setSearch] = useState("");
  const clock = useMemo(() => movementClock(timeZone), [timeZone]);
  const allowWeights = canStore(scope, "weights");
  const index = useMemo(
    () => (allowWeights ? weightIndex(weights) : null),
    [allowWeights, weights],
  );
  const ledger = useRef<HTMLElement>(null);
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState(blank);
  const pending = new Set(data.outbox.flatMap(subjects));
  const conflicts = new Set(
    [
      ...data.conflicts,
      ...(data.reviews ?? []).filter((c) => !c.decision),
    ].flatMap((c) => subjects(c.command)),
  );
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
      (!filter.birth || birthLabels[birthMode(a)] === filter.birth) &&
      (!filter.lot || (a.lot?.code ?? "Sem lote") === filter.lot) &&
      (!filter.status ||
        (a.status === "active" ? "Ativo" : "Encerrado") === filter.status),
  );
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const active = Math.min(page, lastPage);
  const start = active * pageSize;
  const end = start + pageSize;
  function navigate(to: number) {
    setPage(to);
    ledger.current?.scrollIntoView?.({ block: "start" });
  }
  const pagination = lastPage > 0 && (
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
      className={
        inLot
          ? "sheet ledger lot-members"
          : "sheet ledger lot-members herd-directory"
      }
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
        {field("birth", "Nascimento", Object.values(birthLabels))}
        {!inLot && lots && field("lot", "Lote", choices.lot)}
        {!inLot && field("status", "Situação", ["Ativo", "Encerrado"])}
      </SearchFilters>
      <div className="lot-caption">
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
          {!inLot && <span>Lote</span>}
          <span>Último peso confirmado</span>
          <span className="text-right">{inLot ? "Acesso" : "Situação"}</span>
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
                  {ageText(a)}
                  {a.months !== null && (
                    <span className="birth-source">
                      {ageReference(a) ?? birthLabels[birthMode(a)]}
                    </span>
                  )}
                </small>
              </span>
              {!inLot && (
                <span className="member-lot">
                  {!lots ? (
                    "Sem acesso"
                  ) : a.lot ? (
                    <>
                      {a.lot.name}
                      <small>{a.lot.code}</small>
                    </>
                  ) : (
                    "Sem lote"
                  )}
                </span>
              )}
              <span className="member-weight">
                {!index ? (
                  "Sem acesso"
                ) : reading && reading.grams !== null ? (
                  <>
                    <b>{kg(reading.grams / 1000)} kg</b>
                    <small>
                      {date(clock.day(new Date(reading.at).toISOString()))}
                    </small>
                  </>
                ) : (
                  "Sem peso"
                )}
              </span>

              <span className="row-state">
                <span className="member-link">
                  Ficha <ChevronRight aria-hidden="true" />
                </span>
                {!inLot && (
                  <small>{a.status === "active" ? "Ativo" : "Encerrado"}</small>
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
            </button>
          );
        })}
      </div>
      {pagination}
    </section>
  );
}
