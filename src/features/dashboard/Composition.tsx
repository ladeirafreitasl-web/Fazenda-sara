import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { phases, total } from "./demo";

// Cada arco tem comprimento normalizado em 100. A legenda informa os valores exatos.
const segments = phases.map(({ name, count }, i) => {
  const start = phases.slice(0, i).reduce((sum, phase) => sum + phase.count, 0);
  const share = (count / total) * 100;
  return {
    name,
    count,
    start: (start / total) * 100,
    share,
    percent: Math.round(share) + "%",
  };
});

function PhaseChart() {
  return (
    <div className="phase-chart" aria-hidden="true">
      <svg viewBox="0 0 260 135" fill="none">
        {segments.map((p) => (
          <path
            key={p.name}
            data-phase={p.name}
            d="M18 130a112 112 0 0 1 224 0"
            pathLength={100}
            strokeWidth={29}
            stroke="var(--phase)"
            strokeDasharray={`${p.share - 0.95} 100`}
            strokeDashoffset={-p.start - 0.475}
          />
        ))}
        {Array.from({ length: 41 }, (_, i) => (
          <path
            key={i}
            d={i % 5 ? "M39 130h4" : "M39 130h9"}
            stroke="currentColor"
            strokeWidth={1.3}
            transform={`rotate(${i * 4.5} 130 130)`}
          />
        ))}
      </svg>
      <span>
        Ciclo <em>completo</em>
      </span>
    </div>
  );
}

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
      <PhaseChart />
      <ul className="chart-key">
        {segments.map((p) => (
          <li key={p.name} data-phase={p.name}>
            <span className="phase-name">{p.name}</span>
            <span className="phase-values">
              <small>{byHead ? p.percent : p.count + " cab."}</small>
              <strong>{byHead ? p.count : p.percent}</strong>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
