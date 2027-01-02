import { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { canStore, type Scope, type Snapshot } from "@/domain/field";
import type { Payload } from "@/data/local/vault";
import { isGroup, type GroupCommand } from "@/sync/group";
import { heads, lotLabels } from "./fieldFormat";
import { lotClock, author } from "./LotManagement";
import { principalTags } from "@/domain/identification";
import { movementTab } from "./profileSections";
interface Entry {
  id: string;
  at: string;
  recorded?: string;
  actor?: string | null;
  status: string;
  notes: string | null;
  reason: string;
  dest: string | null;
  comment?: string;
  list: { animal_id: string; from_lot_id: string | null }[];
}
function collect(data: Payload) {
  const byId = new Map<string, Snapshot["moves"]>();
  for (const m of data.base.moves) {
    const items = byId.get(m.id) ?? [];
    items.push(m);
    byId.set(m.id, items);
  }
  const rows: Entry[] = [];
  for (const h of data.base.groups ?? []) {
    const list = byId.get(h.id);
    if (!list?.length) continue;
    rows.push({
      id: h.id,
      at: list[0].at,
      recorded: h.recorded_at,
      actor: h.actor_id,
      status: "Confirmada",
      notes: h.notes,
      reason: list[0].reason,
      dest: list[0].to_lot_id,
      list,
    });
  }
  const seen = new Set<string>();
  function add(c: GroupCommand, status: string, comment?: string) {
    if (seen.has(c.op_id)) return;
    seen.add(c.op_id);
    rows.push({
      id: c.op_id,
      at: c.occurred_at,
      actor: c.actor_id,
      status,
      reason: c.data.reason,
      notes: c.data.notes,
      dest: c.data.to_lot_id,
      list: c.data.members,
      comment,
    });
  }
  for (const c of data.outbox) if (isGroup(c)) add(c, "Pendente");
  for (const r of data.reviews ?? [])
    if (isGroup(r.command))
      add(r.command, r.decision ? "Recusada" : "Conflito", r.decision?.note);
  for (const r of data.conflicts)
    if (isGroup(r.command)) add(r.command, "Conflito");
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

type Props = {
  data: Payload;
  view: Snapshot;
  scope: Scope;
  timeZone?: string;
  lotId?: string;
  animal?: string;
  select?: (id: string, tab: number) => void;
  demoSync?: () => void;
  demoOnline?: boolean;
};
export function GroupJournal({
  data,
  view,
  scope,
  timeZone,
  lotId,
  animal,
  select,
  demoSync,
  demoOnline,
}: Props) {
  const [limit, more] = useState(10);
  if (!canStore(scope, "movements") || !canStore(scope, "lots")) return null;
  const groups = collect(data).filter(
    (g) =>
      (!lotId ||
        g.dest === lotId ||
        g.list.some((m) => m.from_lot_id === lotId)) &&
      (!animal || g.list.some((m) => m.animal_id === animal)),
  );
  if (!groups.length) return null;
  const lot = lotLabels(view.lots);
  const tags = canStore(scope, "identifications") ? principalTags(view) : null;
  const { stamp, label } = lotClock(timeZone);
  return (
    <section className="sheet group-journal">
      <h2>
        <ArrowRightLeft />
        Movimentações coletivas
      </h2>
      <small>{label}</small>
      {groups.slice(0, limit).map((g) => {
        const names = [...new Set(g.list.map((m) => m.from_lot_id))]
          .map(lot)
          .join(", ");
        const pending = g.status === "Pendente";
        return (
          <article key={g.id}>
            <div className="lot-caption">
              <b>
                {names} → {lot(g.dest)}
              </b>
              <span className="pill" data-state={g.status}>
                {g.status}
              </span>
            </div>
            <small>
              {stamp(g.at)} · {heads(g.list.length)} · {author(g.actor, scope)}
            </small>
            <p>{g.reason}</p>
            {pending && (
              <small>
                {demoSync ? "Simulação em memória." : "Salva neste aparelho."} A
                composição confirmada continua disponível até sincronizar.
              </small>
            )}
            {(g.status === "Conflito" || g.status === "Recusada") && (
              <small>
                Grupo não aplicado.{" "}
                {g.comment || "Consulte a central de sincronização."}
              </small>
            )}
            <details>
              <summary>Ver operação e animais</summary>
              <small>Operação · {g.id}</small>
              {g.recorded && <small>Registro · {stamp(g.recorded)}</small>}
              {g.notes && <p>Observações · {g.notes}</p>}
              <div className="group-list">
                {g.list.map((m) => (
                  <div className="group-person" key={m.animal_id}>
                    {select ? (
                      <button onClick={() => select(m.animal_id, movementTab)}>
                        {tags?.get(m.animal_id)?.value ?? m.animal_id} ·{" "}
                        {lot(m.from_lot_id)}
                      </button>
                    ) : (
                      <b>
                        {tags?.get(m.animal_id)?.value ?? m.animal_id} ·{" "}
                        {lot(m.from_lot_id)}
                      </b>
                    )}
                    {tags?.has(m.animal_id) && <small>{m.animal_id}</small>}
                  </div>
                ))}
              </div>
            </details>
            {pending && demoSync && (
              <button
                className="outline"
                disabled={!demoOnline}
                onClick={demoSync}
              >
                Simular confirmação
              </button>
            )}
          </article>
        );
      })}
      {limit < groups.length && (
        <button className="outline" onClick={() => more(limit + 10)}>
          Ver mais operações
        </button>
      )}
    </section>
  );
}
