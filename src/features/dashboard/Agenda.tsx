import { useState } from "react";
import {
  Check,
  CheckCheck,
  CircleCheck,
  History,
  ListFilter,
  type LucideProps,
} from "lucide-react";
import type { ComponentType } from "react";
import { Pasture, AnimalHealth, Feed, FieldBook } from "@/components/FarmIcons";
import { tasks } from "./demo";

const areaIcons: Record<string, ComponentType<LucideProps>> = {
  Manejo: FieldBook,
  Pastagens: Pasture,
  Sanidade: AnimalHealth,
  Nutrição: Feed,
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
  now: Date;
  onToggle: (id: string) => void;
}

export function Agenda({ done, now, onToggle }: AgendaProps) {
  const minute = now.getHours() * 60 + now.getMinutes();
  const [pendingOnly, setPendingOnly] = useState(false);
  const visible = tasks.filter((t) => !pendingOnly || !done.includes(t.id));
  return (
    <section className="agenda" aria-labelledby="agenda-heading">
      <div className="panel-header">
        <h2 id="agenda-heading">Agenda de hoje</h2>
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
        {visible.map((t) => {
          const [hour, minutes] = t.time.split(":").map(Number);
          const checked = done.includes(t.id);
          const state = checked
            ? "Concluída"
            : minute > hour * 60 + minutes
              ? "Atrasada"
              : "Pendente";
          return (
            <li key={t.id} data-state={state}>
              <label>
                <span className="task-check">
                  <input
                    type="checkbox"
                    checked={checked}
                    aria-label={`${t.time} ${t.title} ${t.area}`}
                    aria-describedby={`state-${t.id}`}
                    onChange={() => onToggle(t.id)}
                  />
                  <Check size={15} />
                </span>
                <time dateTime={t.time}>{t.time}</time>
                <span className="task-title">{t.title}</span>
                <span className="task-state" id={`state-${t.id}`}>
                  {state}
                </span>
                <AreaTag area={t.area} />
              </label>
            </li>
          );
        })}
      </ul>
      {!visible.length && (
        <p className="agenda-complete" role="status">
          <CheckCheck size={24} />
          Nenhuma tarefa pendente.
        </p>
      )}
    </section>
  );
}

export function RecentActivity({ done }: Pick<AgendaProps, "done">) {
  // A ordem de conclusão já está disponível na própria lista da agenda.
  const recent = done
    .slice()
    .reverse()
    .map((id) => tasks.find((task) => task.id === id));
  return (
    <section className="activity" aria-labelledby="activity-heading">
      <div className="panel-header">
        <h2 id="activity-heading">Atividades recentes</h2>
        <span className="activity-period">
          <History size={15} />
          Nesta sessão
        </span>
      </div>
      {recent.length ? (
        <ol aria-live="polite">
          {recent.map(
            (task) =>
              task && (
                <li key={task.id}>
                  <CircleCheck size={21} aria-hidden="true" />
                  <span className="activity-event">
                    <span>Conclusão de tarefa</span>
                    <strong>{task.title}</strong>
                  </span>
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
    </section>
  );
}
