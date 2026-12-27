import { useState } from "react";
import { Weighing } from "@/components/FarmIcons";
import { canStore, type Snapshot, type Scope } from "@/domain/field";
import { canWrite } from "@/sync/field";
import { AnimalPicker, animalName } from "./AnimalPicker";
import { kg, movementClock, newestWeights } from "./fieldFormat";
import { date, type Animal } from "./herd";
import type { Save } from "./AnimalForm";

export function WeightLog({
  animals,
  scope,
  view,
  save,
  busy,
  timeZone,
  demo = false,
  pending,
}: {
  animals: Animal[];
  scope: Scope;
  view: Snapshot;
  save: Save;
  busy: boolean;
  timeZone?: string;
  demo?: boolean;
  pending: Set<string>;
}) {
  const [id, select] = useState("");
  const [limit, setLimit] = useState(50);
  const identifiers = canStore(scope, "identifications");
  const labels = new Map(
    animals.map((a) => [a.id, animalName(a, identifiers)]),
  );
  const selected = animals.find((a) => a.id === id && a.status === "active");
  const clock = movementClock(timeZone);
  const weights = newestWeights(view.weights);
  return (
    <div className="weighing-log">
      {canWrite(scope, "weights") && (
        <section className="sheet">
          <h2>
            <Weighing aria-hidden />
            Nova pesagem
          </h2>
          <form
            className="weighing-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!selected || busy) return;
              save([
                {
                  kind: "weights",
                  animal_id: selected.id,
                  weight_kg: String(new FormData(e.currentTarget).get("kg")),
                },
              ]);
            }}
          >
            <AnimalPicker
              animals={animals}
              identifiers={identifiers}
              value={id}
              onSelect={select}
            />
            <label>
              Peso em kg
              <input name="kg" inputMode="decimal" placeholder="0,0" required />
            </label>
            <button className="primary" disabled={busy || !selected}>
              {demo ? "Simular pesagem" : "Registrar no aparelho"}
            </button>
          </form>
        </section>
      )}
      <section className="sheet">
        <div className="lot-caption">
          <h2>Histórico de pesagens</h2>
          <small>{clock.label}</small>
        </div>
        {!weights.length ? (
          <p>Nenhuma pesagem registrada.</p>
        ) : (
          <ol>
            {weights.slice(0, limit).map((w) => (
              <li key={w.id}>
                <b>
                  {labels.get(w.animal_id) ?? w.animal_id.slice(0, 8)}
                  {pending.has(w.id) && <small>Pendente</small>}
                </b>
                <time dateTime={w.occurred_at}>
                  {date(clock.day(w.occurred_at))} · {clock.time(w.occurred_at)}
                </time>
                <strong>{kg(Number(w.weight_kg))} kg</strong>
              </li>
            ))}
          </ol>
        )}
        {weights.length > limit && (
          <button className="outline" onClick={() => setLimit(limit + 50)}>
            Ver mais pesagens
          </button>
        )}
      </section>
    </div>
  );
}
