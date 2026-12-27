import { useState, type FormEvent } from "react";
import { Check, Plus, PenLine } from "lucide-react";
import { idTypes, type IdentityChange, type Snapshot } from "@/domain/field";
import { identifier, typeNames, identityLabels } from "@/domain/identification";
import type { Animal } from "./herd";
import type { Save } from "./AnimalForm";

type Kind = IdentityChange["type"];
type Tag = Snapshot["tags"][number];
type Action = IdentityChange["action"];
type Props = {
  animal: Animal;
  view: Snapshot;
  allowed: boolean;
  save: Save;
  busy: boolean;
  when: (at: string) => string;
  demo: boolean;
  pending: Set<string>;
};

function IdentityForm({
  animal,
  view,
  save,
  busy,
  demo,
  close,
  current,
  available,
}: Props & { close: () => void; current?: Tag; available: Kind[] }) {
  const [action, setAction] = useState<Action>(current ? "replace" : "assign");
  const [error, report] = useState("");
  const needsValue = action === "assign" || action === "replace";
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const type = current?.kind ?? available.find((t) => t === form.get("type"));
    if (!type) return;
    const value = needsValue
      ? identifier(String(form.get("value") ?? ""))
      : null;
    if (needsValue && !value)
      return report(
        "Use até 48 letras de A a Z, números, hífen ou sublinhado.",
      );
    if (value && view.tags.some((t) => t.value === value))
      return report(
        "Este código já consta na propriedade. Confira também as identificações anteriores.",
      );
    report("");
    save([
      {
        kind: "identifications",
        animal_id: animal.id,
        action,
        type,
        value,
        previous: current?.value ?? null,
      },
    ]);
  }
  return (
    <form className="id-edit" onSubmit={submit}>
      <h3>
        {current
          ? typeNames[current.kind] + " · " + current.value
          : "Nova identificação"}
      </h3>
      <div className="fields">
        {current ? (
          <label>
            Operação
            <select
              name="action"
              value={action}
              onChange={(e) => {
                setAction(e.target.value as Action);
                report("");
              }}
            >
              <option value="replace">Substituir</option>
              <option value="lost">Registrar perda</option>
              <option value="damaged">Registrar dano</option>
              {animal.principal?.value !== current.value && (
                <option value="primary">Tornar principal</option>
              )}
            </select>
          </label>
        ) : (
          <label>
            Tipo
            <select name="type">
              {available.map((t) => (
                <option key={t} value={t}>
                  {typeNames[t]}
                </option>
              ))}
            </select>
          </label>
        )}
        {needsValue && (
          <label>
            Novo código
            <input
              name="value"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={48}
              required
              placeholder="Digite a identificação"
            />
          </label>
        )}
      </div>
      <small>
        {action === "primary"
          ? "Esta identificação passará a representar o animal nas consultas."
          : action === "assign"
            ? "O código interno do animal será mantido."
            : "A vigência atual será encerrada. O valor continuará no histórico e não poderá ser reutilizado."}
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>
          <Check />
          {demo ? "Simular" : "Confirmar"}{" "}
          {identityLabels[action].toLocaleLowerCase("pt-BR")}
        </button>
        <button type="button" className="outline" onClick={close}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
export function AnimalIdentities(props: Props) {
  const { animal, view, allowed, when, demo, pending } = props;
  const [editing, edit] = useState<Kind | "add">();
  const [limit, setLimit] = useState(30);
  const tags = view.tags.filter((t) => t.animal_id === animal.id);
  const active = tags.filter((t) => !t.until);
  const closed = tags.filter((t) => t.until).reverse();
  const available = idTypes.filter((k) => !active.some((t) => t.kind === k));
  const reasons = new Map(
    view.identity_events
      ?.filter((e) => e.animal_id === animal.id && e.action !== "primary")
      .map((e) => [e.previous, identityLabels[e.action]]),
  );
  const current = active.find((t) => t.kind === editing);
  return (
    <>
      <div className="permanent">
        <small>Código permanente</small>
        <strong>{animal.id}</strong>
      </div>
      {demo && (
        <small>
          Demonstração · As alterações de identificação ficam somente nesta
          página até recarregar.
        </small>
      )}
      {!active.length && (
        <p>Sem identificação vigente. Use o código permanente.</p>
      )}
      {active.map((t) => (
        <div className="id-row" key={t.kind}>
          <div>
            <small>
              {typeNames[t.kind]} ·{" "}
              {animal.principal?.kind === t.kind ? "Principal" : "Secundária"}
            </small>
            <strong>{t.value}</strong>
            <small>
              Desde {when(t.since)}
              {t.op_id && pending.has(t.op_id) ? " · Pendente" : ""}
            </small>
          </div>
          {allowed && (
            <button
              className="outline"
              aria-label={"Alterar " + typeNames[t.kind] + " " + t.value}
              onClick={() => edit(t.kind)}
            >
              <PenLine /> Alterar
            </button>
          )}
        </div>
      ))}
      {allowed && !!available.length && !editing && (
        <button className="outline" onClick={() => edit("add")}>
          <Plus />
          Nova identificação
        </button>
      )}
      {allowed && editing && (
        <IdentityForm
          {...props}
          key={editing}
          current={current}
          available={available}
          close={() => edit(undefined)}
        />
      )}
      {closed.length > 0 && (
        <>
          <h3>Identificações anteriores</h3>
          <ol className="profile-log">
            {closed.slice(0, limit).map((t) => (
              <li key={t.since + t.kind}>
                <b>
                  {typeNames[t.kind]} {t.value}
                </b>
                <span>{reasons.get(t.value) ?? "Vigência encerrada"}</span>
                <small>
                  {when(t.since)} até {when(t.until!)}
                </small>
              </li>
            ))}
          </ol>
          {limit < closed.length && (
            <button className="outline" onClick={() => setLimit(limit + 30)}>
              Mais identificações
            </button>
          )}
        </>
      )}
    </>
  );
}
