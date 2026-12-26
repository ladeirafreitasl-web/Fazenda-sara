import { useId, type ReactNode } from "react";
import { heads, type HerdDistributionData } from "@/lib/herdDistribution";
import "./herd-distribution.css";

interface Props {
  data: HerdDistributionData;
  byHead?: boolean;
  renderCount?: (index: number, name: string, count: number) => ReactNode;
}

// A mesma distribuição alimenta a rosca, a legenda acessível e as barras.
export function HerdDistribution({ data, byHead = true, renderCount }: Props) {
  const hatch = useId();
  const { total, segments } = data;
  const slices = segments.filter((item) => item.count > 0);
  return (
    <div
      className="herd-distribution"
      data-editing={!!renderCount}
      data-by-head={byHead}
    >
      <div className="phase-chart">
        <svg viewBox="0 0 160 160" fill="none" aria-hidden="true">
          {slices.some(({ name }) => name === "Sem informação") && (
            <defs>
              <pattern
                id={hatch}
                patternUnits="userSpaceOnUse"
                width="6"
                height="6"
                patternTransform="rotate(-45)"
              >
                <rect width="6" height="6" fill="var(--color-foreground)" />
                <rect width="1.8" height="6" fill="var(--color-card)" />
              </pattern>
            </defs>
          )}
          <g transform="rotate(-90 80 80)" strokeWidth="24">
            <circle cx="80" cy="80" r="66" stroke="var(--color-border)" />
            {slices.map(({ name, share, start }) => (
              <circle
                key={name}
                data-phase={name}
                cx="80"
                cy="80"
                r="66"
                pathLength="100"
                stroke={
                  name === "Sem informação" ? `url(#${hatch})` : "var(--phase)"
                }
                strokeDasharray={`${share} 100`}
                strokeDashoffset={-start}
              />
            ))}
          </g>
          {slices.length > 1 &&
            slices.map(({ name, start, share }, i) => {
              const previous = slices.at(i - 1)!;
              return (
                <path
                  key={name}
                  d="M80 1v26"
                  stroke="var(--color-card)"
                  strokeWidth={Math.min(2.5, share, previous.share)}
                  transform={`rotate(${start * 3.6} 80 80)`}
                />
              );
            })}
        </svg>
        <div className="chart-total" aria-live="polite" aria-atomic="true">
          <span>{renderCount ? "Simulação" : "Total"}</span>
          <strong data-length={String(total).length}>
            {heads.format(total)}
          </strong>
          <span>{total === 1 ? "cabeça" : "cabeças"}</span>
        </div>
      </div>
      <ul className="chart-key">
        {segments.map(({ name, count, percent, share }, index) => (
          <li key={name} data-phase={name}>
            <span className="phase-name">{name}</span>
            {renderCount ? (
              <>
                <span className="edit-percent">{percent}</span>
                {renderCount(index, name, count)}
              </>
            ) : (
              <span className="phase-values">
                <small>
                  {byHead ? percent : heads.format(count) + " cab."}
                </small>
                <strong>{byHead ? heads.format(count) : percent}</strong>
              </span>
            )}
            <span className="phase-track" aria-hidden="true">
              <span style={{ width: share + "%" }} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
