import { useState } from "react";
import { CalendarDays, ClipboardCheck, Sunrise } from "lucide-react";
import { RanchGate } from "@/components/FarmIcons";
import { Cattle } from "@/components/Cattle";
import { Card } from "@/components/ui/card";
import { tasks, total, lots } from "./demo";
import { Composition } from "./Composition";
import { Agenda, RecentActivity } from "./Agenda";
import "./dashboard.css";

function Welcome() {
  const date = new Date().toLocaleDateString("pt-BR", { dateStyle: "full" });
  return (
    <section className="welcome" aria-label="Boas-vindas">
      <p className="welcome-kicker">
        <Sunrise size={21} />
        Boas-vindas ao
      </p>
      <h2>Vale das Araras</h2>
      <p className="welcome-date">
        <CalendarDays size={16} />
        {date[0].toUpperCase() + date.slice(1)}
      </p>
    </section>
  );
}

function Indicators({ pending }: { pending: number }) {
  const stats = [
    {
      label: "Total do rebanho",
      value: total,
      unit: "cabeças",
      icon: Cattle,
      art: "cattle",
    },
    {
      label: "Lotes ativos",
      value: lots,
      unit: "lotes",
      icon: RanchGate,
      art: "pasture",
    },
    {
      label: "Tarefas pendentes",
      value: pending,
      unit: "de " + tasks.length,
      icon: ClipboardCheck,
      art: "notebook",
    },
  ];
  return (
    <section className="indicators" aria-label="Indicadores">
      {stats.map(({ label, value, unit, icon: Icon, art }) => (
        <Card key={label} className={"indicator " + art}>
          <h2>
            <span>
              <Icon size={21} aria-hidden="true" />
            </span>
            {label}
          </h2>
          <p aria-live={art === "notebook" ? "polite" : undefined}>
            <strong>{value}</strong> {unit}
          </p>
        </Card>
      ))}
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
      <p className="text-center text-xs leading-5 text-muted-foreground">
        Demonstração · As alterações são descartadas ao recarregar a página.
      </p>
    </div>
  );
}
