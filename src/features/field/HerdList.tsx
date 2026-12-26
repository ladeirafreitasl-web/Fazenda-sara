import { useState } from "react";
import { ChevronRight, Search, CloudUpload } from "lucide-react";
import { Adjustments } from "@/components/FarmIcons";
import { options, sexName, type Animal } from "./herd";
import { canStore, type Scope } from "../../domain/field";
import type { Payload } from "../../data/local/vault";
import { target } from "../../sync/field";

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
  inLot = false,
}: {
  animals: Animal[];
  scope: Scope;
  data: Payload;
  select: (id: string) => void;
  inLot?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [show, setShow] = useState(false);
  const [filter, setFilter] = useState(blank);
  const [limit, setLimit] = useState(50);
  const pending = new Set(data.outbox.map(target));
  const conflicts = new Set(data.conflicts.map((c) => target(c.command)));
  const lots = canStore(scope, "lots") && canStore(scope, "movements");
  const identifiers = canStore(scope, "identifications");
  const count = Object.values(filter).filter(Boolean).length;
  const filtered = animals
    .filter(
      (a) =>
        (identifiers ? a.search : a.id).includes(search.toLowerCase().trim()) &&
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
    )
    .sort((a, b) =>
      (identifiers ? a.label : a.id).localeCompare(
        identifiers ? b.label : b.id,
        "pt-BR",
        { numeric: true },
      ),
    );
  function field(key: keyof typeof blank, label: string, choices: string[]) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={filter[key]}
          onChange={(e) => setFilter({ ...filter, [key]: e.target.value })}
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
    <section className="sheet ledger">
      <div className="actions">
        <label className="finder">
          <Search />
          <input
            type="search"
            aria-label="Buscar animal"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              identifiers ? "Brinco, chip ou código" : "Código permanente"
            }
          />
        </label>
        <button
          className="outline"
          onClick={() => setShow(!show)}
          aria-expanded={show}
        >
          <Adjustments />
          Filtros{count ? " · " + count : ""}
        </button>
      </div>
      {show && (
        <div className="fields filters">
          {field("sex", "Sexo", ["Fêmea", "Macho"])}
          {field("breed", "Raça", options(animals.map((a) => a.record?.breed)))}
          {field(
            "category",
            "Categoria",
            options(animals.map((a) => a.record?.category ?? "Sem categoria")),
          )}
          {field(
            "phase",
            "Fase produtiva",
            options(animals.map((a) => a.record?.phase ?? "Sem informação")),
          )}
          {field("age", "Idade", ageGroups)}
          {!inLot &&
            lots &&
            field(
              "lot",
              "Lote",
              options(animals.map((a) => a.lot?.code ?? "Sem lote")),
            )}
          {!inLot && field("status", "Situação", ["Ativo", "Encerrado"])}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <h2>
          {filtered.length === 1 ? "1 animal" : filtered.length + " animais"}
        </h2>
        {(count > 0 || search) && (
          <button
            onClick={() => {
              setSearch("");
              setFilter(blank);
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
      {filtered.length > 0 && (
        <div className="herd-row column-head" aria-hidden="true">
          <span>Identificação</span>
          <span>Categoria e fase</span>
          <span>Sexo e idade</span>
          <span>Lote</span>
          <span>Situação</span>
        </div>
      )}
      <div>
        {filtered.slice(0, limit).map((a) => (
          <button className="herd-row" key={a.id} onClick={() => select(a.id)}>
            <span className="row-id">
              <b>{identifiers ? a.label : a.id.slice(0, 8).toUpperCase()}</b>
              <small>{a.record?.breed ?? "Raça não informada"}</small>
            </span>
            <span>
              {a.record?.category ?? "Sem categoria"}
              <small>{a.record?.phase ?? "Fase não informada"}</small>
            </span>
            <span>
              {sexName(a.sex)}
              <small>
                {a.months === null
                  ? "Idade desconhecida"
                  : a.months === 1
                    ? "1 mês"
                    : a.months + " meses"}
              </small>
            </span>
            <span>{lots ? (a.lot?.name ?? "Sem lote") : "Sem acesso"}</span>
            <span className="row-state">
              <span className={a.status === "active" ? "pill" : "pill closed"}>
                {a.status === "active" ? "Ativo" : "Encerrado"}
              </span>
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
            <ChevronRight />
          </button>
        ))}
      </div>
      {limit < filtered.length && (
        <button className="outline" onClick={() => setLimit(limit + 50)}>
          Ver mais animais
        </button>
      )}
    </section>
  );
}
