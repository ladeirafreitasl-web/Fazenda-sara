import { useState, type FormEvent } from "react";
import {
  FileText,
  GitBranch,
  History,
  MoveRight,
  Tag,
  Archive,
} from "lucide-react";
import {
  AnimalHealth,
  Breeding,
  Feed,
  Weighing,
  Cattle,
} from "@/components/FarmIcons";
import { canStore, type Snapshot, type Scope } from "../../domain/field";
import { canWrite } from "../../sync/field";
import { lotLabels, kg, movementClock, newestWeights } from "./fieldFormat";
import { type Animal, recordOf, date, sexName, day } from "./herd";
import type { Save } from "./AnimalForm";

const sections = [
  ["Visão geral", Cattle],
  ["Identificação", Tag],
  ["Genealogia", GitBranch],
  ["Pesagens", Weighing],
  ["Reprodução", Breeding],
  ["Sanidade", AnimalHealth],
  ["Nutrição", Feed],
  ["Movimentações", MoveRight],
  ["Histórico de operações", History],
  ["Documentos e fotografias", FileText],
] as const;
const future = (
  <p className="notice">
    Módulo planejado. O registro e a consulta dessa área ainda não estão
    disponíveis.
  </p>
);
const denied = (
  <p className="notice">
    Esta informação exige permissão de leitura e uso offline.
  </p>
);
const actionNames = {
  register: "Entrada no rebanho",
  edit: "Ficha editada",
  exit: "Saída do rebanho",
};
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
}) {
  const [page, setPage] = useState(initial);
  const [exit, setExit] = useState(false);
  const active = a.status === "active",
    r = a.record;
  const weights = newestWeights(
    view.weights.filter((w) => w.animal_id === a.id),
  );
  const tags = view.tags.filter((t) => t.animal_id === a.id).reverse();
  const moves = view.moves.filter((m) => m.animal_id === a.id).reverse();
  const lot = lotLabels(view.lots);
  const clock = movementClock(timeZone);
  const moveWhen = (at: string) => date(clock.day(at)) + " · " + clock.time(at);
  const history = [
    ...view.records
      .filter((x) => x.animal_id === a.id)
      .map((x) => ({
        at: x.at,
        label: actionNames[x.action],
        info: [x.category, x.phase, x.reason].filter(Boolean).join(" · "),
      })),
    ...tags.map((t) => ({
      at: t.since,
      label: t.kind === "ear_tag" ? "Brinco" : "Chip",
      info: t.value,
    })),
    ...moves.map((m) => ({
      at: m.at,
      label: "Movimentação",
      info: lot(m.from_lot_id) + " → " + lot(m.to_lot_id),
    })),
    ...weights.map((w) => ({
      at: w.occurred_at,
      label: "Pesagem",
      info: kg(Number(w.weight_kg)) + " kg",
    })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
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
            onClick={() => setPage(i)}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <section className="sheet">
        <h2>{sections[page][0]}</h2>
        {page === 0 && (
          <>
            {rows([
              ["Código permanente", a.id],
              ["Situação", active ? "Ativo" : "Encerrado"],
              ["Sexo", sexName(a.sex)],
              ["Raça", r?.breed],
              ["Nascimento", date(a.born_on)],
              ["Categoria", r?.category],
              ["Fase produtiva", r?.phase],
              [
                "Lote",
                canStore(scope, "movements") && canStore(scope, "lots")
                  ? lot(a.lot?.id ?? null)
                  : "Sem acesso",
              ],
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
        {page === 1 &&
          (canStore(scope, "identifications") ? (
            <>
              <p className="break-all">Código permanente · {a.id}</p>
              {!tags.length && <p>Sem identificações registradas.</p>}
              {tags.map((t) => (
                <p key={t.since + t.kind}>
                  <strong>
                    {t.kind === "ear_tag" ? "Brinco" : "Chip"} {t.value}
                  </strong>{" "}
                  · {date(t.since)} até {t.until ? date(t.until) : "o presente"}
                </p>
              ))}
            </>
          ) : (
            denied
          ))}
        {page === 2 && (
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
        )}
        {page === 3 &&
          (canStore(scope, "weights") ? (
            <>
              {active && canWrite(scope, "weights") && (
                <form
                  key={weights.length}
                  className="actions"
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
                    Registrar no aparelho
                  </button>
                </form>
              )}
              {!weights.length && <p>Nenhuma pesagem registrada.</p>}
              {weights.map((w) => (
                <p key={w.id}>
                  {moveWhen(w.occurred_at)} ·{" "}
                  <strong>{kg(Number(w.weight_kg))} kg</strong>
                </p>
              ))}
            </>
          ) : (
            denied
          ))}
        {page === 7 &&
          (canStore(scope, "movements") && canStore(scope, "lots") ? (
            <>
              {active && canWrite(scope, "movements") && (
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
                          .filter((l) => l.active && l.id !== a.lot?.id)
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
                    disabled={busy || (!a.lot && !view.lots.length)}
                  >
                    Registrar movimentação
                  </button>
                </form>
              )}
              {!moves.length && <p>Nenhuma movimentação registrada.</p>}
              {moves.length > 0 && <small>{clock.label}</small>}
              {moves.map((m) => (
                <p key={m.id}>
                  <time dateTime={m.at}>{moveWhen(m.at)}</time> ·{" "}
                  {lot(m.from_lot_id)} → {lot(m.to_lot_id)} · {m.reason}
                </p>
              ))}
            </>
          ) : (
            denied
          ))}
        {page === 8 && (
          <>
            <small>
              Operações visíveis para o seu acesso, incluindo as pendentes neste
              aparelho.
            </small>
            {history.map((e, i) => (
              <p key={i}>
                {e.label === "Movimentação" ? moveWhen(e.at) : date(e.at)} ·{" "}
                <strong>{e.label}</strong> {e.info}
              </p>
            ))}
          </>
        )}
        {[4, 5, 6, 9].includes(page) && future}
      </section>
    </div>
  );
}
