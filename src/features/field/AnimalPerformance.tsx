import { useState } from "react";
import type { Snapshot } from "@/domain/field";
import { kg } from "./fieldFormat";
import { date } from "./herd";
import { daily, period, reading, type Performance } from "./profileData";

export function WeightTrend({ stats: p }: { stats: Performance }) {
  if (!p.prior) return null;
  const points = [...p.points].reverse();
  const max = Math.max(...points.map((v) => v.grams)),
    min = Math.min(...points.map((v) => v.grams));
  const first = points[0];
  const coords = points.map((v) => ({
    x: 6 + (348 * (v.day - first.day)) / (p.last.day - first.day),
    y: min === max ? 50 : 92 - (84 * (v.grams - min)) / (max - min),
  }));
  const line = coords.map((pt) => pt.x + "," + pt.y).join(" ");
  return (
    <figure className="weight-trend">
      <figcaption>
        Evolução do peso <small>{points.length} datas · kg</small>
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
        {coords.map(({ x, y }, i) =>
          coords.length <= 30 || !i || i === coords.length - 1 ? (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="4.5"
              fill="currentColor"
              stroke="var(--paper)"
              strokeWidth="1.5"
            >
              <title>{date(points[i].at) + " · " + reading(points[i])}</title>
            </circle>
          ) : null,
        )}
      </svg>
      <div>
        <span>
          {reading(first)}
          <small>{date(first.at)}</small>
        </span>
        <span>
          {reading(p.last)}
          <small>{date(p.last.at)}</small>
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
        </div>
        <div>
          <dt>Peso anterior</dt>
          <dd>{p.prior ? reading(p.prior) : "—"}</dd>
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
          <dt>GMD</dt>
          <dd>{daily(p)}</dd>
        </div>
      </dl>
      <small>
        {period(p)} <br />
        Apenas datas confirmadas, com a última leitura válida de cada dia.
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
            <b>
              {new Intl.NumberFormat("pt-BR", {
                maximumFractionDigits: 3,
              }).format(Number(w.weight_kg))}{" "}
              kg
            </b>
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
