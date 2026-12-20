import { useState } from "react";
import { Relief } from "@/components/Identity";
import { tasks, total, lots } from "./demo";
import { Composition } from "./Composition";
import { Agenda, RecentActivity } from "./Agenda";
import "./dashboard.css";

function Welcome() {
  const date = new Date();
  const format = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("pt-BR", options);
  return (
    <section className="welcome" aria-label="Boas-vindas">
      <div>
        <p className="eyebrow">Boas-vindas ao</p>
        <h2>
          Vale <em>das</em> Araras
        </h2>
      </div>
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
      <Relief />
      <div className="herd-total">
        <h2>Total do rebanho</h2>
        <p>
          <strong>{total}</strong> cabeças
        </p>
      </div>
      <div className="herd-details">
        <div>
          <h2>Lotes ativos</h2>
          <p>{lots}</p>
        </div>
        <div>
          <h2>Tarefas pendentes</h2>
          <p aria-live="polite">
            <span>{pending}</span> <small>de {tasks.length}</small>
          </p>
        </div>
      </div>
      <div className="herd-print" aria-hidden="true" />
    </section>
  );
}

export function Dashboard() {
  const [done, setDone] = useState<string[]>([]);
  function toggleTask(id: string) {
    setDone((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  return (
    <div className="dashboard">
      <Welcome />
      <Indicators pending={tasks.length - done.length} />
      <div className="dashboard-panels">
        <Composition />
        <Agenda done={done} onToggle={toggleTask} />
      </div>
      <RecentActivity done={done} />
      <p className="demo-note">
        Demonstração · As alterações são descartadas ao recarregar a página.
      </p>
    </div>
  );
}
