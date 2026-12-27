import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { HerdDistribution } from "@/components/HerdDistribution";
import type { HerdDistributionData } from "@/lib/herdDistribution";
import { demoTotals } from "./demo";

interface Props {
  data: HerdDistributionData;
  simulation: string[] | null;
  onChange?: (values: string[] | null) => void;
}

// As edições pertencem apenas à demonstração, sem acesso à sessão ou à fila.
export function Composition({ data, simulation, onChange }: Props) {
  const [unit, setUnit] = useState("Cabeças");
  function restore() {
    onChange?.(demoTotals.phases.map(([, count]) => String(count)));
  }

  function controls(index: number, name: string, count: number) {
    if (!simulation) return null;
    const values = simulation;
    function update(value: string) {
      if (!/^\d{0,6}$/.test(value)) return;
      onChange?.(values.map((v, i) => (i === index ? value : v)));
    }
    return (
      <div className="phase-counter">
        <button
          type="button"
          aria-label={`Diminuir ${name}`}
          disabled={!count}
          onClick={() => update(String(count - 1))}
        >
          <Minus size={16} />
        </button>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Animais em ${name}`}
          value={values[index]}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={() => update(String(count))}
          onChange={(event) => update(event.currentTarget.value)}
        />
        <button
          type="button"
          aria-label={`Aumentar ${name}`}
          disabled={count >= 999999}
          onClick={() => update(String(count + 1))}
        >
          <Plus size={16} />
        </button>
      </div>
    );
  }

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
      <HerdDistribution
        data={data}
        byHead={unit === "Cabeças"}
        renderCount={simulation ? controls : undefined}
      />
      {onChange && (
        <div className="simulation">
          <button
            type="button"
            aria-expanded={!!simulation}
            onClick={() => (simulation ? onChange(null) : restore())}
          >
            {simulation ? (
              <ChevronUp size={17} />
            ) : (
              <SlidersHorizontal size={17} />
            )}
            {simulation ? "Encerrar" : "Simular distribuição"}
          </button>
          {simulation && (
            <button type="button" onClick={restore}>
              <RotateCcw size={16} /> Restaurar
            </button>
          )}
        </div>
      )}
      {simulation && (
        <p className="simulation-note">
          Simulação local. Encerrar restaura os valores iniciais.
        </p>
      )}
    </section>
  );
}
