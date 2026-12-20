import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { phases, total } from "./demo";

// A régua de cada fase usa como referência o total do rebanho.
const segments = phases.map(({ name, count }) => {
  const share = (count / total) * 100;
  return { name, count, share, percent: Math.round(share) + "%" };
});

export function Composition() {
  const [unit, setUnit] = useState("Cabeças");
  const byHead = unit === "Cabeças";
  return (
    <section className="composition" aria-labelledby="phase-heading">
      <div className="panel-header">
        <h2 id="phase-heading">Rebanho por fase</h2>
        <label className="unit-selector">
          <select
            aria-label="Unidade do rebanho"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          >
            <option>Cabeças</option>
            <option>Percentual</option>
          </select>
          <ChevronDown size={15} />
        </label>
      </div>
      <ul className="chart-key">
        {segments.map((p) => (
          <li key={p.name}>
            <span className="phase-name">{p.name}</span>
            <span className="phase-values">
              <small>{byHead ? p.percent : p.count + " cab."}</small>
              <strong>{byHead ? p.count : p.percent}</strong>
            </span>
            <span className="key-track" aria-hidden="true">
              <span style={{ width: p.share + "%" }} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
