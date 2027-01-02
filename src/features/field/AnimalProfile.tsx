import { subjects, isGroup } from "@/sync/group";
import { GroupJournal } from "./GroupJournal";
import { pendingLot } from "@/sync/lot";
import { useState, type FormEvent } from "react";
import { MoveRight, Archive } from "lucide-react";
import { movementTab, sections } from "./profileSections";
import type { Payload } from "@/data/local/vault";
import { canStore, type Snapshot, type Scope } from "@/domain/field";
import { canWrite } from "@/sync/field";
import { lotLabels, movementClock, newestWeights } from "./fieldFormat";
import {
  ageReference,
  ageText,
  birthText,
  type Animal,
  recordOf,
  date,
  sexName,
  day,
} from "./herd";
import type { Save } from "./AnimalForm";
import { AnimalPerformance } from "./AnimalPerformance";
import { AnimalIdentities } from "./AnimalIdentities";
import {
  daily,
  individualHistory,
  performanceFor,
  period,
  reading,
} from "./profileData";
import "./profile.css";

const denied = (
  <p className="notice">
    Esta informação exige permissão de leitura e uso offline.
  </p>
);
function rows(values: (string | null | undefined)[][]) {
  return (
    <dl className="facts">
      {values.map(([key, v]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{v ?? "Não informado"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function AnimalProfile({
  animal: a,
  animals,
  view,
  scope,
  save,
  busy,
  select,
  initial,
  timeZone,
  data,
  demo,
}: {
  animal: Animal;
  animals: Animal[];
  view: Snapshot;
  scope: Scope;
  save: Save;
  busy: boolean;
  select: (id: string) => void;
  initial: number;
  timeZone?: string;
  data: Payload;
  demo: boolean;
}) {
  const [page, setPage] = useState(initial);
  const [exit, setExit] = useState(false);
  const active = a.status === "active",
    r = a.record;

  const [limit, expand] = useState(40);
  const more = (
    <button className="outline" onClick={() => expand(limit + 40)}>
      Mostrar mais
    </button>
  );
  const weightsAllowed = canStore(scope, "weights");
  const weights = weightsAllowed
    ? newestWeights(view.weights.filter((w) => w.animal_id === a.id))
    : [];
  const stats = performanceFor(weightsAllowed ? data.base.weights : [], a.id);
  const moves = view.moves.filter((m) => m.animal_id === a.id).reverse();
  const pendingOps = data.outbox.filter((c) => subjects(c).includes(a.id));
  const pending = new Set(pendingOps.flatMap((c) => [c.op_id, c.data.id]));
  const issues =
    data.conflicts.some((i) => subjects(i.command).includes(a.id)) ||
    data.reviews?.some(
      (i) => !i.decision && subjects(i.command).includes(a.id),
    );
  const lot = lotLabels(view.lots);
  const clock = movementClock(timeZone);
  const moveWhen = (at: string) => date(clock.day(at)) + " · " + clock.time(at);
  const history = page === 5 ? individualHistory(a.id, view, scope, data) : [];
  const canSee = canStore(scope, "identifications");
  const birthRows = [
    [
      "Nascimento",
      a.date_precision === "approximate" ? "Desconhecido" : birthText(a),
    ],
    ["Idade atual", a.months === null ? "Não informada" : ageText(a)],
    ...(a.date_precision === "approximate"
      ? [["Idade aproximada na referência", ageReference(a)]]
      : []),
  ];
  function submit(callback: (data: FormData) => void) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      callback(new FormData(e.currentTarget));
    };
  }
  return (
    <div className="profile">
      <nav className="sections" aria-label="Seções da ficha">
        {sections.map(([label, Icon], i) => (
          <button
            key={label}
            aria-pressed={page === i}
            onClick={() => {
              setPage(i);
              expand(40);
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <section className="sheet">
        <h2>
          {page === 3
            ? "Pesagens e desempenho"
            : page === 5
              ? "Histórico individual"
              : sections[page][0]}
        </h2>

        {issues && (
          <div className="notice" data-tone="warning">
            Conflito em análise. Consulte a central antes de alterar a ficha.
          </div>
        )}
        {pendingOps.length > 0 && (
          <div className="notice" data-tone="warning">
            Alterações pendentes neste aparelho · {pendingOps.length}. Os
            indicadores de peso usam os dados confirmados.
          </div>
        )}
        {page === 0 && (
          <>
            {weightsAllowed && (
              <div className="profile-summary">
                <div>
                  <small>Último peso</small>
                  <strong>{reading(stats.last)}</strong>
                  <small>
                    {stats.last
                      ? date(clock.day(stats.last.at))
                      : "Sem leitura válida"}
                  </small>
                </div>
                <div>
                  <small>GMD</small>
                  <strong>{daily(stats)}</strong>
                  <small>{period(stats)}</small>
                </div>
              </div>
            )}
            {rows([
              ["Código permanente", a.id],
              [
                "Identificação principal",
                canSee
                  ? (a.principal?.value ?? "Sem identificação")
                  : "Sem acesso",
              ],
              [
                "Lote atual",
                canStore(scope, "movements") && canStore(scope, "lots")
                  ? lot(a.lot?.id ?? null)
                  : "Sem acesso",
              ],
              ...birthRows,
              ["Entrada", date(r?.entered_on)],
              ["Origem", r?.origin],
              ...(!active
                ? [
                    ["Saída", date(r?.exit_on)],
                    ["Motivo", r?.reason],
                  ]
                : []),
            ])}
            {active && canWrite(scope, "exit") && (
              <>
                <button
                  className="outline critical"
                  onClick={() => setExit(!exit)}
                >
                  <Archive />
                  Registrar saída
                </button>
                {exit &&
                  (!r ? (
                    <p>
                      Complete a data de entrada editando a ficha antes da
                      saída.
                    </p>
                  ) : a.lot ? (
                    <p>
                      Registre a retirada do lote na aba Movimentações antes de
                      encerrar a ficha.
                    </p>
                  ) : (
                    <form
                      onSubmit={submit((d) =>
                        save([
                          {
                            kind: "exit",
                            animal_id: a.id,
                            detail: {
                              ...recordOf(a),
                              exit_on: String(d.get("date")),
                              reason: String(d.get("reason")).trim(),
                            },
                          },
                        ]),
                      )}
                    >
                      <div className="fields">
                        <label>
                          Data da saída
                          <input
                            type="date"
                            name="date"
                            required
                            defaultValue={day()}
                            min={r.entered_on}
                            max={day()}
                          />
                        </label>
                        <label>
                          Motivo da saída
                          <input name="reason" maxLength={120} required />
                        </label>
                      </div>
                      <p>
                        A ficha será encerrada. O histórico será preservado.
                      </p>
                      <button className="primary critical" disabled={busy}>
                        Confirmar saída
                      </button>
                    </form>
                  ))}
              </>
            )}
          </>
        )}

        {page === 1 && (
          <>
            {rows([
              ["Código permanente", a.id],
              ["Situação", active ? "Ativo" : "Encerrado"],
              ["Sexo", sexName(a.sex)],
              ["Raça", r?.breed],
              ["Categoria", r?.category],
              ["Fase produtiva", r?.phase],
              ...birthRows,
              ["Origem", r?.origin],
            ])}
            <h3>Filiação registrada</h3>
            <div className="fields">
              {(["sire", "dam"] as const).map((k) => {
                const parent = animals.find((an) => an.id === r?.[k]);
                return (
                  <div key={k}>
                    <h3>{k === "sire" ? "Pai" : "Mãe"}</h3>
                    {parent ? (
                      <button
                        className="outline"
                        onClick={() => select(parent.id)}
                      >
                        {parent.label}
                        <MoveRight />
                      </button>
                    ) : (
                      <p>Não informado</p>
                    )}
                  </div>
                );
              })}
              <div>
                <h3>Descendentes registrados</h3>
                {animals
                  .filter(
                    (b) => b.record?.sire === a.id || b.record?.dam === a.id,
                  )
                  .map((b) => (
                    <button
                      key={b.id}
                      className="outline"
                      onClick={() => select(b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
              </div>
            </div>
            <details>
              <summary>Áreas previstas para integração</summary>
              <p>
                Reprodução, genealogia ampliada, sanidade, nutrição, histórico
                econômico, documentos e fotografias ainda não estão disponíveis.
              </p>
            </details>
          </>
        )}
        {page === 2 &&
          (canSee ? (
            <AnimalIdentities
              key={a.version}
              animal={a}
              view={view}
              allowed={active && canWrite(scope, "identifications")}
              busy={busy}
              save={save}
              when={moveWhen}
              demo={demo}
              pending={pending}
            />
          ) : (
            denied
          ))}
        {page === 3 &&
          (weightsAllowed ? (
            <>
              <small>{clock.label}</small>
              {active && canWrite(scope, "weights") && (
                <form
                  key={weights.length}
                  className="actions profile-weighing"
                  onSubmit={submit((d) =>
                    save([
                      {
                        kind: "weights",
                        animal_id: a.id,
                        weight_kg: String(d.get("kg")),
                      },
                    ]),
                  )}
                >
                  <label>
                    Peso em kg
                    <input name="kg" inputMode="decimal" required />
                  </label>
                  <button disabled={busy} className="primary">
                    {demo ? "Simular pesagem" : "Registrar no aparelho"}
                  </button>
                </form>
              )}

              <AnimalPerformance
                weights={weights}
                stats={stats}
                pending={pending}
                when={moveWhen}
              />
            </>
          ) : (
            denied
          ))}
        {page === movementTab &&
          (canStore(scope, "movements") && canStore(scope, "lots") ? (
            <>
              <GroupJournal
                data={data}
                view={view}
                scope={scope}
                animal={a.id}
                timeZone={timeZone}
              />
              {active &&
                !pendingOps.some(isGroup) &&
                canWrite(scope, "movements") && (
                  <form
                    key={moves.length}
                    onSubmit={submit((d) =>
                      save([
                        {
                          kind: "movements",
                          animal_id: a.id,
                          to_lot_id: String(d.get("lot")) || null,
                          reason: String(d.get("reason")).trim(),
                        },
                      ]),
                    )}
                  >
                    <div className="fields">
                      <label>
                        Destino
                        <select name="lot">
                          {a.lot && <option value="">Retirar do lote</option>}
                          {view.lots
                            .filter(
                              (l) =>
                                l.active &&
                                l.id !== a.lot?.id &&
                                pendingLot(data, l.id)?.data.action !== "close",
                            )
                            .map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Motivo
                        <input name="reason" required maxLength={240} />
                      </label>
                    </div>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        (!a.lot &&
                          !view.lots.some(
                            (l) =>
                              l.active &&
                              pendingLot(data, l.id)?.data.action !== "close",
                          ))
                      }
                    >
                      Registrar movimentação
                    </button>
                  </form>
                )}
              {!moves.length && <p>Nenhuma movimentação confirmada.</p>}
              {moves.length > 0 && <small>{clock.label}</small>}
              {moves.slice(0, limit).map((m) => (
                <p key={m.id}>
                  <time dateTime={m.at}>{moveWhen(m.at)}</time> ·{" "}
                  {lot(m.from_lot_id)} → {lot(m.to_lot_id)} · {m.reason} ·{" "}
                  {pending.has(m.id) ? "Pendente" : "Confirmado"}
                </p>
              ))}
              {limit < moves.length && more}
            </>
          ) : (
            denied
          ))}

        {page === 5 && (
          <>
            <small>
              {clock.label} · Registros disponíveis para o seu acesso
            </small>
            {!history.length && <p>Nenhum evento disponível.</p>}
            <ol className="timeline">
              {history.slice(0, limit).map((e, i) => (
                <li key={i} data-status={e.status}>
                  <div>
                    <strong>{e.title}</strong>
                    <small>{e.status}</small>
                  </div>
                  <time dateTime={e.at}>{moveWhen(e.at)}</time>
                  <p>{e.info}</p>
                  {e.actor === scope.actor_id ? (
                    <small>Registrado por você</small>
                  ) : e.actor && scope.owner ? (
                    <details>
                      <summary>Responsável</summary>
                      <small>Código de usuário · {e.actor}</small>
                    </details>
                  ) : null}
                </li>
              ))}
            </ol>
            {limit < history.length && more}
          </>
        )}
      </section>
    </div>
  );
}
