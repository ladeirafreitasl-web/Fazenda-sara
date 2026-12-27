import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { Snapshot } from "@/domain/field";
import { kg } from "./fieldFormat";
import { date } from "./herd";
import { daily, period, reading, type Performance } from "./profileData";

export function WeightTrend({ stats: p }: { stats: Performance }) {
  const [selected, setSelected] = useState<number | null>(null);
  if (!p.prior) return null;
  const points = [...p.points].reverse();
  const max = Math.max(...points.map((v) => v.grams)),
    min = Math.min(...points.map((v) => v.grams));
  const first = points[0];
  const match = points.findIndex((pt) => pt.day === selected);
  const index = match < 0 ? points.length - 1 : match;
  const focus = points[index];
  const coords = points.map((v) => ({
    x: 6 + (348 * (v.day - first.day)) / (p.last.day - first.day),
    y: min === max ? 50 : 92 - (84 * (v.grams - min)) / (max - min),
  }));
  const line = coords.map((pt) => pt.x + "," + pt.y).join(" ");
  return (
    <figure className="weight-trend">
      <figcaption>
        Evolução do peso <small>{points.length} datas · UTC</small>
      </figcaption>
      <svg
        viewBox="0 0 360 100"
        role="img"
        aria-label={
          "Peso de " +
          reading(first) +
          " em " +
          date(first.at) +
          " até " +
          reading(p.last) +
          " em " +
          date(p.last.at)
        }
      >
        <path
          d="M6 8H354 M6 50H354 M6 92H354"
          stroke="currentColor"
          strokeDasharray="3 4"
          opacity=".25"
        />
        <polygon
          points={"6,96 " + line + " 354,96"}
          fill="currentColor"
          opacity=".08"
        />
        <polyline
          points={line}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <line
          x1={coords[index].x}
          x2={coords[index].x}
          y1={coords[index].y}
          y2={96}
          stroke="currentColor"
          strokeDasharray="2 2"
          opacity=".5"
        />
        {coords.map(({ x, y }, i) =>
          coords.length <= 30 ||
          !i ||
          i === coords.length - 1 ||
          i === index ? (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === index ? 6 : 4}
              onClick={() => setSelected(points[i].day)}
              style={{ cursor: "pointer" }}
              fill="currentColor"
              stroke="var(--paper)"
              strokeWidth="1.5"
            >
              <title>{date(points[i].at) + " · " + reading(points[i])}</title>
            </circle>
          ) : null,
        )}
      </svg>
      <div className="trend-range">
        <small>{date(first.at)}</small>
        <small>{date(p.last.at)}</small>
      </div>
      <div className="trend-focus">
        <button
          type="button"
          className="outline"
          aria-label="Pesagem anterior"
          disabled={index === 0}
          onClick={() => setSelected(points[index - 1].day)}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite">
          <b>{reading(focus)}</b>
          <small>
            {date(focus.at)} · {index + 1} de {points.length}
          </small>
        </span>
        <button
          type="button"
          className="outline"
          aria-label="Próxima pesagem"
          disabled={index === points.length - 1}
          onClick={() => setSelected(points[index + 1].day)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="trend-minmax">
        <span>
          <small>Mínimo</small>
          {kg(min / 1000)} kg
        </span>
        <span>
          <small>Máximo</small>
          {kg(max / 1000)} kg
        </span>
      </div>
    </figure>
  );
}

export function AnimalPerformance({
  stats: p,
  weights,
  pending,
  when,
}: {
  stats: Performance;
  weights: Snapshot["weights"];
  pending: Set<string>;
  when: (at: string) => string;
}) {
  const [limit, show] = useState(50);
  if (!weights.length) return <p>Nenhuma pesagem registrada.</p>;
  const hasPending = weights.some((w) => pending.has(w.id));
  return (
    <div className="performance">
      <dl className="facts">
        <div>
          <dt>Último peso</dt>
          <dd>{reading(p.last)}</dd>
          {p.last && (
            <dd>
              <small>{date(p.last.at)} UTC</small>
            </dd>
          )}
        </div>
        <div>
          <dt>Peso anterior</dt>
          <dd>{p.prior ? reading(p.prior) : "—"}</dd>
          {p.prior && (
            <dd>
              <small>{date(p.prior.at)} UTC</small>
            </dd>
          )}
        </div>
        <div>
          <dt>Variação</dt>
          <dd>
            {p.delta === null
              ? "—"
              : (p.delta > 0 ? "+" : "") + kg(p.delta) + " kg"}
          </dd>
        </div>
        <div>
          <dt>Ganho médio diário (GMD)</dt>
          <dd>{daily(p)}</dd>
        </div>
      </dl>
      <small>
        {period(p)} <br />
        {p.prior && "GMD = variação de peso ÷ dias decorridos. "}Última leitura
        válida de cada dia UTC, somente com pesagens confirmadas.
      </small>
      {hasPending && (
        <p className="notice">
          Pesagens pendentes ficam fora dos cálculos até a sincronização.
        </p>
      )}
      <WeightTrend stats={p} />
      <h3>Registros de pesagem</h3>
      <ol className="profile-log">
        {weights.slice(0, limit).map((w) => (
          <li key={w.id}>
            <b>{kg(Number(w.weight_kg))} kg</b>
            <span>{when(w.occurred_at)}</span>
            <small>{pending.has(w.id) ? "Pendente" : "Confirmado"}</small>
          </li>
        ))}
      </ol>
      {limit < weights.length && (
        <button className="outline" onClick={() => show(limit + 50)}>
          Mais pesagens
        </button>
      )}
    </div>
  );
}
