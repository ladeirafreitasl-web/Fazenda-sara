import { useState } from "react";
import { History, ArrowRight } from "lucide-react";
import { Cattle } from "@/components/FarmIcons";
import { canStore, type Scope, type Snapshot } from "@/domain/field";
import { lotActions, lotKeys, lotLabelsByField, type Lot } from "@/domain/lot";
import { principalTags } from "@/domain/identification";
import { lotClock, author } from "./LotManagement";
import { lotPeriods } from "./lotPeriods";
import { daily, performanceFor, reading } from "./profileData";
import { kg, newestWeights } from "./fieldFormat";
export function LotHistory({
  lot,
  base,
  scope,
  timeZone,
  select,
}: {
  lot: Lot;
  base: Snapshot;
  scope: Scope;
  timeZone?: string;
  select: (id: string) => void;
}) {
  const [limit, more] = useState(20);
  const { stamp, label } = lotClock(timeZone);
  const changes = (base.lot_events ?? [])
    .filter((e) => e.lot_id === lot.id)
    .reverse();
  const tags = canStore(scope, "identifications") ? principalTags(base) : null;
  const periods = lotPeriods(base, lot.id, scope);
  const weigh = canStore(scope, "weights");
  return (
    <div className="lot-archive">
      <section className="sheet">
        <h2>
          <History />
          Histórico do lote
        </h2>
        <small>Registros confirmados · {label}</small>
        {changes.slice(0, limit).map((e) => (
          <article key={e.op_id} className="lot-event">
            <h3>
              {lotActions[e.action]} <small>Versão {e.version}</small>
            </h3>
            <p>
              {stamp(e.at)} · {author(e.actor_id, scope)}
            </p>
            {e.reason && (
              <p>
                <b>
                  {e.before.active ? "Ativo" : "Encerrado"} →{" "}
                  {e.after.active ? "Ativo" : "Encerrado"}
                </b>{" "}
                · {e.reason}
              </p>
            )}
            {e.action === "reopen" && e.before.closed_at && (
              <p>Encerramento anterior · {stamp(e.before.closed_at)}</p>
            )}
            {e.action === "edit" && (
              <dl>
                {lotKeys
                  .filter((k) => e.before[k] !== e.after[k])
                  .map((k) => (
                    <div key={k}>
                      <dt>{lotLabelsByField[k]}</dt>
                      <dd>
                        <span>{e.before[k] ?? "—"}</span>
                        <ArrowRight aria-label="alterado para" />
                        <b>{e.after[k] ?? "—"}</b>
                      </dd>
                    </div>
                  ))}
              </dl>
            )}
            <small>Registrado em {stamp(e.recorded_at)}</small>
          </article>
        ))}
        {changes.length <= limit && lot.opened_at && (
          <article className="lot-event">
            <h3>Abertura</h3>
            <p>
              {stamp(lot.opened_at)} · {author(lot.created_by, scope)}
            </p>
            <p>
              {lot.code} · {changes.at(-1)?.before.name ?? lot.name}
            </p>
          </article>
        )}
        {lot.closed_at && !changes.some((e) => e.action === "close") && (
          <p>
            Encerramento registrado em {stamp(lot.closed_at)}. Sem evento
            detalhado disponível.
          </p>
        )}
        {!lot.opened_at && !changes.length && (
          <p>Histórico cadastral indisponível nesta cópia.</p>
        )}
      </section>
      {canStore(scope, "movements") && (
        <section className="sheet">
          <h2>
            <Cattle /> Permanências e desempenho histórico
          </h2>
          <small>
            Por passagem no lote, da entrada até antes da saída. O GMD usa as
            duas últimas datas UTC válidas desse período. O brinco exibido é o
            atual.
          </small>
          {!periods.length && (
            <p className="notice">Sem passagens registradas nesta cópia.</p>
          )}
          {periods.slice(0, limit).map((s) => {
            const stats = performanceFor(s.readings, s.animal);
            return (
              <article className="lot-stay" key={s.start + s.animal}>
                <button onClick={() => select(s.animal)}>
                  {tags?.get(s.animal)?.value ?? s.animal}
                  <ArrowRight />
                </button>
                <p>Entrada · {stamp(s.start)}</p>
                <p>
                  {s.end ? "Saída · " + stamp(s.end) : "Permanência em curso"}
                </p>
                {weigh ? (
                  <>
                    <div className="lot-pair">
                      <div>
                        <small>Último peso no período</small>
                        <b>{reading(stats.last)}</b>
                      </div>
                      <div>
                        <small>GMD no período</small>
                        <b>{daily(stats)}</b>
                      </div>
                    </div>
                    {!!s.readings.length && (
                      <details>
                        <summary>Pesagens ({s.readings.length})</summary>
                        {newestWeights(s.readings).map((w) => (
                          <p key={w.id}>
                            {stamp(w.occurred_at)} · {kg(Number(w.weight_kg))}{" "}
                            kg
                          </p>
                        ))}
                      </details>
                    )}
                  </>
                ) : (
                  <p>Sem acesso às pesagens.</p>
                )}
              </article>
            );
          })}
        </section>
      )}
      {Math.max(changes.length, periods.length) > limit && (
        <button className="outline" onClick={() => more(limit + 20)}>
          Ver mais registros
        </button>
      )}
    </div>
  );
}
