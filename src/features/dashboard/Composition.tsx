import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { Cattle } from "@/components/Cattle";
import { phases, total } from "./demo";

// Cada circunferência usa 100 unidades, com um pequeno intervalo entre as fases.
const gap = 0.9;
const segments = phases.map((phase, index) => {
  const before = phases.slice(0, index).reduce((sum, p) => sum + p.count, 0);
  return {
    ...phase,
    start: (before / total) * 100,
    share: (phase.count / total) * 100,
  };
});

export function Composition() {
  const [unit, setUnit] = useState("Cabeças");
  return (
    <Card className="panel composition">
      <div className="panel-header">
        <CardTitle>Rebanho por fase</CardTitle>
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
      <div className="composition-content">
        <div className="herd-chart">
          <svg aria-hidden="true" viewBox="0 0 120 120" className="-rotate-90">
            {segments.map((p) => (
              <circle
                key={p.name}
                cx="60"
                cy="60"
                r="51"
                pathLength="100"
                strokeDasharray={`${p.share - gap} 100`}
                strokeDashoffset={-p.start - gap / 2}
                fill="none"
                stroke={p.color}
                strokeWidth="17"
              />
            ))}
          </svg>
          <div className="chart-label">
            <Cattle size={26} />
            <strong>{total}</strong>
            <span>cabeças</span>
          </div>
        </div>
        <ul className="chart-key">
          {segments.map((p) => (
            <li key={p.name}>
              {p.name}
              <strong>
                {unit === "Cabeças" ? p.count : Math.round(p.share) + "%"}
              </strong>
              <span className="key-track" aria-hidden="true">
                <span
                  style={{ backgroundColor: p.color, width: p.share + "%" }}
                />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
