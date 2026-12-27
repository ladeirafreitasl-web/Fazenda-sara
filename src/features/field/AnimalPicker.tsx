import { useId, useRef, useState } from "react";
import { Search, Check } from "lucide-react";
import type { Animal } from "./herd";

export function animalName(a: Animal, identifiers: boolean) {
  return identifiers && a.tag ? a.tag : a.id.slice(0, 8).toUpperCase();
}

// Só a escolha explícita de uma opção fornece o UUID que pode ser enviado.
export function AnimalPicker({
  animals,
  identifiers,
  value,
  onSelect,
  label = "Animal",
}: {
  animals: Animal[];
  identifiers: boolean;
  value: string;
  onSelect: (id: string) => void;
  label?: string;
}) {
  const uid = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const selected = animals.find((a) => a.id === value && a.status === "active");
  const term = query.trim().toLowerCase();
  const matches = animals.filter(
    (a) =>
      a.status === "active" &&
      (identifiers ? a.search : a.id.toLowerCase()).includes(term),
  );
  // Um código exato pode vir depois de centenas de correspondências por prefixo.
  const exact =
    term &&
    matches.find((a) =>
      (identifiers ? a.search : a.id.toLowerCase()).split(" ").includes(term),
    );
  const visible = exact
    ? [exact, ...matches.filter((a) => a.id !== exact.id).slice(0, 19)]
    : matches.slice(0, 20);
  const current = Math.min(cursor, visible.length - 1);
  function choose(animal: Animal) {
    onSelect(animal.id);
    setQuery("");
    setOpen(false);
    setCursor(0);
  }
  return (
    <div
      className="animal-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label htmlFor={uid}>{label}</label>
      <div className="animal-query">
        {selected ? <Check aria-hidden /> : <Search aria-hidden />}
        <input
          id={uid}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={uid + "-results"}
          autoComplete="off"
          placeholder={
            identifiers ? "Brinco, chip ou código" : "Código permanente"
          }
          aria-activedescendant={
            open && current >= 0 ? uid + "-" + current : undefined
          }
          value={
            selected
              ? animalName(selected, identifiers) +
                " · " +
                selected.id.slice(-8)
              : query
          }
          onFocus={(e) => {
            e.currentTarget.select();
            setOpen(true);
          }}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            if (value) onSelect("");
            setQuery(e.target.value);
            setCursor(0);
            setOpen(true);
            if (list.current) list.current.scrollTop = 0;
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              return;
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (visible[current]) choose(visible[current]);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              const next = Math.max(
                0,
                Math.min(
                  visible.length - 1,
                  open ? current + (e.key === "ArrowDown" ? 1 : -1) : 0,
                ),
              );
              setCursor(next);
              list.current?.children[next]?.scrollIntoView?.({
                block: "nearest",
              });
            }
          }}
        />
      </div>
      <div hidden={!open} className="animal-options">
        <div
          role="listbox"
          id={uid + "-results"}
          aria-label="Animais ativos"
          ref={list}
        >
          {visible.map((a, i) => (
            <button
              key={a.id}
              id={uid + "-" + i}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={i === current}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(a)}
            >
              <b>{animalName(a, identifiers)}</b>
              <small>{a.id.slice(-8)}</small>
            </button>
          ))}
        </div>
        {!matches.length && (
          <small role="status">Nenhum animal ativo encontrado.</small>
        )}
        {matches.length > visible.length && (
          <small role="status">
            Primeiros 20 de {matches.length}. Refine a busca.
          </small>
        )}
      </div>
    </div>
  );
}
