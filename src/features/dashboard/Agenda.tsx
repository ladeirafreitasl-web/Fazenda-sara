import { useState } from "react";
import {
  CalendarDays,
  Check,
  CheckCheck,
  CircleCheck,
  HeartPulse,
  History,
  ListFilter,
  Wheat,
  type LucideProps,
} from "lucide-react";
import type { ComponentType } from "react";
import { Pasture } from "@/components/FarmIcons";
import { Card, CardTitle } from "@/components/ui/card";
import { tasks } from "./demo";

const areaIcons: Record<string, ComponentType<LucideProps>> = {
  Manejo: CalendarDays,
  Pastagens: Pasture,
  Sanidade: HeartPulse,
  Nutrição: Wheat,
};

function AreaTag({ area }: { area: string }) {
  const Icon = areaIcons[area];
  return (
    <span className="area" data-area={area}>
      {Icon && <Icon size={14} aria-hidden="true" />}
      {area}
    </span>
  );
}

interface AgendaProps {
  done: string[];
  onToggle: (id: string) => void;
}

export function Agenda({ done, onToggle }: AgendaProps) {
  const [pendingOnly, setPendingOnly] = useState(false);
  const visible = tasks.filter((t) => !pendingOnly || !done.includes(t.id));
  return (
    <Card className="panel agenda">
      <div className="panel-header">
        <CardTitle>Agenda de hoje</CardTitle>
        <button
          aria-pressed={pendingOnly}
          onClick={() => setPendingOnly(!pendingOnly)}
          className="filter"
        >
          <ListFilter size={16} />
          {pendingOnly ? "Ver todas" : "Só pendentes"}
        </button>
      </div>
      <ul className="task-list">
        {visible.map((t) => (
          <li key={t.id}>
            <label>
              <span className="task-check">
                <input
                  type="checkbox"
                  checked={done.includes(t.id)}
                  onChange={() => onToggle(t.id)}
                />
                <Check size={14} />
              </span>
              <time>{t.time}</time>
              <span className="task-title">{t.title}</span>
              <AreaTag area={t.area} />
            </label>
          </li>
        ))}
      </ul>
      {!visible.length && (
        <p className="agenda-complete" role="status">
          <CheckCheck size={24} />
          Nenhuma tarefa pendente.
        </p>
      )}
    </Card>
  );
}

export function RecentActivity({ done }: Pick<AgendaProps, "done">) {
  // A ordem de conclusão já está disponível na própria lista da agenda.
  const recent = done
    .slice()
    .reverse()
    .map((id) => tasks.find((task) => task.id === id));
  return (
    <Card className="panel activity">
      <div className="panel-header">
        <CardTitle>Atividades recentes</CardTitle>
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <History size={15} />
          Nesta sessão
        </span>
      </div>
      {recent.length ? (
        <ol>
          {recent.map(
            (task) =>
              task && (
                <li key={task.id}>
                  <CircleCheck size={18} />
                  <span>Conclusão de tarefa · {task.title}</span>
                  <AreaTag area={task.area} />
                </li>
              ),
          )}
        </ol>
      ) : (
        <p className="activity-empty">
          As tarefas concluídas na agenda aparecerão aqui.
        </p>
      )}
    </Card>
  );
}
