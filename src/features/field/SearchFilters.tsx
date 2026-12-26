import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Adjustments } from "@/components/FarmIcons";

export function SearchFilters({
  label,
  placeholder,
  search,
  onSearch,
  count,
  children,
}: {
  label: string;
  placeholder: string;
  search: string;
  onSearch: (value: string) => void;
  count: number;
  children: ReactNode;
}) {
  const [show, setShow] = useState(false);
  return (
    <>
      <div className="actions field-search">
        <label className="finder">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label={label}
            placeholder={placeholder}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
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
      {show && <div className="fields filters">{children}</div>}
    </>
  );
}
