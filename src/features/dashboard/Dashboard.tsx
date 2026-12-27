import { useEffect, useState } from "react";
import { Cattle } from "@/components/Cattle";
import { FieldBook, RanchGate } from "@/components/FarmIcons";
import { CompanyName, Relief } from "@/components/Identity";
import { heads, herdDistribution } from "@/lib/herdDistribution";
import type { PanelTotals } from "../field/herd";
import { tasks, demoTotals } from "./demo";
import { Composition } from "./Composition";
import { Agenda, RecentActivity } from "./Agenda";
import "./dashboard.css";

// O relógio local orienta apenas a apresentação da agenda de demonstração.
function useLocalMinute() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const time = new Date();
      setNow(time);
      timer = window.setTimeout(refresh, 60000 - (time.getTime() % 60000));
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return now;
}

function Welcome({ date }: { date: Date }) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("pt-BR", options);
  return (
    <section className="welcome" aria-label="Boas-vindas">
      <h2>
        <img
          className="header-mark"
          src="/marca.svg"
          width="80"
          height="80"
          alt=""
        />
        <CompanyName />
      </h2>
      <time className="welcome-date" aria-label={format({ dateStyle: "full" })}>
        <b>{format({ day: "2-digit" })}</b>
        <span>{format({ weekday: "long" })}</span>
        <span>{format({ month: "long", year: "numeric" })}</span>
      </time>
    </section>
  );
}

function Indicators({
  pending,
  lots,
  total,
  simulated,
}: {
  pending: number | null;
  lots: number | null;
  total: number;
  simulated: boolean;
}) {
  return (
    <section className="herd-summary" aria-label="Indicadores">
      <Relief />
      <article className="herd-total">
        <h2>
          <Cattle size={26} />{" "}
          {simulated ? "Total simulado" : "Total do rebanho"}
        </h2>
        <p>
          <strong data-length={String(total).length}>
            {heads.format(total)}
          </strong>{" "}
          {total === 1 ? "cabeça" : "cabeças"}
        </p>
      </article>
      {/* A matriz tinge a gravura em musgo e transforma o fundo preto
          em transparência, mantendo o traço original sem desfoque. */}
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <filter id="herd-ink" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="0.57 0 0 0 0.075
                    0 0.56 0 0 0.125
                    0 0 0.52 0 0.065
                    0 4 0 0 -0.04"
          />
        </filter>
      </svg>
      <div className="herd-print" aria-hidden="true" />
      <article className="metric">
        <span className="metric-icon">
          <RanchGate size={26} />
        </span>
        <div>
          <h2>Lotes ativos</h2>
          <p>
            {lots === null ? (
              "Sem acesso"
            ) : (
              <>
                <strong>{heads.format(lots)}</strong>{" "}
                {lots === 1 ? "lote" : "lotes"}
              </>
            )}
          </p>
        </div>
      </article>
      <article className="metric tasks">
        <span className="metric-icon">
          <FieldBook size={26} />
        </span>
        <div>
          <h2>Tarefas pendentes</h2>
          <p aria-live="polite">
            {pending === null ? (
              "Indisponível"
            ) : (
              <>
                <strong>{pending}</strong> de {tasks.length}
              </>
            )}
          </p>
        </div>
      </article>
    </section>
  );
}

export function Dashboard({ confirmed }: { confirmed?: PanelTotals }) {
  const { phases, lots } = confirmed ?? demoTotals;
  const now = useLocalMinute();
  const [simulation, setSimulation] = useState<string[] | null>(null);
  const simulated = confirmed ? null : simulation;
  const distribution = herdDistribution(
    phases.map(([name, count], i) => [
      name,
      simulated ? Number(simulated[i]) : count,
    ]),
  );
  const [done, setDone] = useState<string[]>([]);
  function toggleTask(id: string) {
    setDone((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  return (
    <div className="dashboard">
      <Welcome date={now} />
      <Indicators
        total={distribution.total}
        simulated={!!simulated}
        lots={lots}
        pending={confirmed ? null : tasks.length - done.length}
      />
      <div className="dashboard-panels">
        <Composition
          data={distribution}
          simulation={simulated}
          onChange={confirmed ? undefined : setSimulation}
        />
        {confirmed ? (
          <section className="agenda" aria-labelledby="agenda-heading">
            <div className="panel-header">
              <h2 id="agenda-heading">Agenda de hoje</h2>
            </div>
            <p className="agenda-complete">
              Agenda operacional ainda indisponível.
            </p>
          </section>
        ) : (
          <Agenda now={now} done={done} onToggle={toggleTask} />
        )}
      </div>
      {confirmed ? (
        <section className="activity">
          <div className="panel-header">
            <h2>Atividades recentes</h2>
          </div>
          <p className="activity-empty">
            Consulte os recibos e as pendências na central de sincronização.
          </p>
        </section>
      ) : (
        <RecentActivity done={done} />
      )}
      <p className="demo-note">
        {confirmed
          ? `Rebanho ativo · Revisão confirmada ${confirmed.revision}. Operações pendentes ficam fora dos indicadores.`
          : "Demonstração · As alterações são descartadas ao recarregar a página."}
      </p>
    </div>
  );
}
