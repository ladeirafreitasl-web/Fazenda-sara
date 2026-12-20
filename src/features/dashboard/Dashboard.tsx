import { useEffect, useState } from "react";
import { Cattle } from "@/components/Cattle";
import { FieldBook, RanchGate } from "@/components/FarmIcons";
import { CompanyName, Relief } from "@/components/Identity";
import { tasks, total, lots } from "./demo";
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

function Indicators({ pending }: { pending: number }) {
  return (
    <section className="herd-summary" aria-label="Indicadores">
      <article className="herd-total">
        <Relief />
        <h2>
          <Cattle size={26} /> Total do rebanho
        </h2>
        <p>
          <strong>{total}</strong> cabeças
        </p>
        <div className="herd-print" aria-hidden="true" />
      </article>
      <article className="metric">
        <span className="metric-icon">
          <RanchGate size={26} />
        </span>
        <div>
          <h2>Lotes ativos</h2>
          <p>
            <strong>{lots}</strong> lotes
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
            <strong>{pending}</strong> de {tasks.length}
          </p>
        </div>
      </article>
    </section>
  );
}

export function Dashboard() {
  const now = useLocalMinute();
  const [done, setDone] = useState<string[]>([]);
  function toggleTask(id: string) {
    setDone((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  return (
    <div className="dashboard">
      <Welcome date={now} />
      <Indicators pending={tasks.length - done.length} />
      <div className="dashboard-panels">
        <Composition />
        <Agenda now={now} done={done} onToggle={toggleTask} />
      </div>
      <RecentActivity done={done} />
      <p className="demo-note">
        Demonstração · As alterações são descartadas ao recarregar a página.
      </p>
    </div>
  );
}
