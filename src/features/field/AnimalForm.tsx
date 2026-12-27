import { identifier } from "@/domain/identification";
import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Cattle, RanchGate } from "@/components/FarmIcons";
import { phases, recordInput } from "../../domain/field";
import type { Entry } from "../../sync/field";
import {
  ageMonths,
  monthText,
  date,
  birthMode,
  birthLabels,
  day,
  recordOf,
  type Animal,
  options,
} from "./herd";

export type Save = (entries: Entry[]) => void;
export function AnimalForm({
  animal,
  animals,
  save,
  tags,
  reserved,
  busy,
  demo = false,
}: {
  animal?: Animal;
  animals: Animal[];
  save: Save;
  tags: boolean;
  reserved?: Set<string>;
  busy: boolean;
  demo?: boolean;
}) {
  const [batch, setBatch] = useState(false);
  const [issue, setIssue] = useState("");
  const [text, setText] = useState("");
  const initial = recordOf(animal);
  const [mode, setMode] = useState(() => birthMode(initial));
  const [born, setBorn] = useState(initial.born_on ?? "");
  const [months, setMonths] = useState(String(initial.approx_age_months ?? ""));
  const [reference, setReference] = useState(initial.age_reference_on ?? "");
  const dated = mode === "exact" || mode === "estimated" || mode === "legacy";
  const elapsed = ageMonths(reference || null);
  const calculated =
    mode === "approximate" &&
    /^\d+$/.test(months) &&
    Number(months) <= 2147483647 &&
    elapsed !== null
      ? Number(months) + elapsed
      : null;
  const codes = text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((s) => identifier(s));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (key: string) => String(form.get(key) ?? "").trim() || null;
    const entered = field("tag");
    const tag = entered ? identifier(entered) : null;
    if ((!batch && entered && !tag) || (batch && codes.includes(null)))
      return setIssue(
        "Use até 48 letras de A a Z, números, hífen ou sublinhado por identificação.",
      );
    if (tags && animal?.tag && !entered)
      return setIssue(
        "Para retirar um brinco, registre perda ou dano em Identificações.",
      );
    if (
      mode === "approximate" &&
      (!/^\d+$/.test(months) ||
        Number(months) > 2147483647 ||
        !reference ||
        reference > day())
    )
      return setIssue(
        "Informe meses inteiros a partir de zero e uma data de referência até hoje.",
      );
    if (dated && !born) return setIssue("Informe a data de nascimento.");
    const birth = dated ? born : null,
      arrival = field("entered");
    if (birth && arrival && birth > arrival)
      return setIssue("O nascimento não pode ser posterior à entrada.");
    if (
      batch &&
      (!codes.length ||
        codes.length > 100 ||
        new Set(codes).size !== codes.length)
    ) {
      setIssue("Informe de 1 a 100 brincos diferentes.");
      return;
    }
    const duplicate = (batch ? codes : [tag]).find(
      (c) => c && c !== animal?.tag && reserved?.has(c),
    );
    if (duplicate)
      return setIssue(
        "O código " +
          duplicate +
          " já foi usado na propriedade. Confira as identificações anteriores.",
      );
    const list = (
      batch ? codes : [tag === animal?.tag ? null : (tag ?? null)]
    ).map((v) =>
      recordInput.safeParse({
        tag: v,
        sex: field("sex"),
        born_on: birth,
        ...(mode === "legacy"
          ? {}
          : {
              date_precision: mode,
              approx_age_months: mode === "approximate" ? Number(months) : null,
              age_reference_on: mode === "approximate" ? reference : null,
            }),
        entered_on: field("entered"),
        exit_on: null,
        reason: null,
        breed: field("breed"),
        category: field("category"),
        origin: field("origin"),
        phase: field("phase"),
        dam: field("dam"),
        sire: field("sire"),
      }),
    );
    if (list.some((value) => !value.success)) {
      setIssue(
        "Confira os campos. Brincos aceitam letras, números, hífen e sublinhado.",
      );
      return;
    }
    setIssue("");
    const entries = list.map((result): Entry => {
      if (!result.success) throw result.error;
      const detail = result.data;
      return animal
        ? { kind: "edit", animal_id: animal.id, detail }
        : { kind: "register", detail };
    });
    save(entries);
  }
  return (
    <form className="sheet animal-form" onSubmit={submit}>
      {!animal && tags && (
        <div className="switch">
          <button
            type="button"
            aria-pressed={!batch}
            onClick={() => setBatch(false)}
          >
            <Cattle />
            Individual
          </button>
          <button
            type="button"
            aria-pressed={batch}
            onClick={() => setBatch(true)}
          >
            <RanchGate />
            Coletivo
          </button>
        </div>
      )}
      <small>
        Sexo e entrada são obrigatórios. Os demais dados são opcionais.
        {batch &&
          " No cadastro coletivo, informe um brinco distinto por animal."}
      </small>
      {batch && (
        <label>
          Brincos do grupo · {codes.length} animais
          <textarea
            rows={3}
            required
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Um brinco por linha ou separados por vírgulas"
          />
          <small>
            Os demais campos são comuns ao grupo. Cada animal recebe seu próprio
            código permanente e recibo.
          </small>
        </label>
      )}
      {animal && <p className="break-all">Código permanente · {animal.id}</p>}
      <div className="fields">
        {!batch && tags && (
          <label>
            Brinco visual
            <input
              name="tag"
              defaultValue={animal?.tag}
              maxLength={48}
              pattern="[a-zA-Z0-9_\-]+"
              placeholder={animal?.tag ? "Manter atual" : "Opcional"}
            />
            {animal?.tag && (
              <small>
                Altere o código somente para substituir o brinco. Use
                Identificações para perda, dano ou chip.
              </small>
            )}
          </label>
        )}
        <label>
          Sexo
          <select name="sex" required defaultValue={animal?.sex ?? ""}>
            <option value="">Selecione</option>
            <option value="F">Fêmea</option>
            <option value="M">Macho</option>
          </select>
        </label>
        <label className="arrival-field">
          Entrada no rebanho
          <input
            type="date"
            name="entered"
            max={day()}
            required
            defaultValue={initial.entered_on}
          />
        </label>
        <fieldset className="birth-fields">
          <legend>Nascimento e idade</legend>
          <div className="birth-inputs">
            <label>
              Informação disponível
              <select
                name="date_precision"
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as keyof typeof birthLabels;
                  if (next === "legacy") setBorn(initial.born_on ?? "");
                  setMode(next);
                  setIssue("");
                }}
              >
                {birthMode(initial) === "legacy" && (
                  <option value="legacy">Precisão não informada</option>
                )}
                <option value="unknown">Nascimento desconhecido</option>
                <option value="exact">Data exata</option>
                <option value="estimated">Data estimada</option>
                <option value="approximate">Idade aproximada</option>
              </select>
            </label>
            {dated && (
              <label>
                Data de nascimento
                <input
                  type="date"
                  name="born"
                  required
                  max={day()}
                  readOnly={mode === "legacy"}
                  value={born}
                  onChange={(e) => setBorn(e.target.value)}
                />
              </label>
            )}
            {mode === "approximate" && (
              <>
                <label>
                  Idade em meses
                  <input
                    type="number"
                    name="approx_age_months"
                    required
                    min="0"
                    step="1"
                    inputMode="numeric"
                    placeholder="Ex. 14"
                    value={months}
                    onChange={(e) => setMonths(e.target.value)}
                  />
                </label>
                <label>
                  Data de referência
                  <input
                    type="date"
                    name="age_reference_on"
                    required
                    max={day()}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
              </>
            )}
          </div>
          {mode === "legacy" && (
            <small>
              Data preservada do cadastro anterior. Para corrigi-la, indique se
              é exata ou estimada.
            </small>
          )}
          {mode === "approximate" && (
            <small aria-live="polite">
              {calculated === null ? (
                "Informe a idade em meses completos e a data em que ela foi estimada."
              ) : (
                <>
                  Em {date(reference)}, {monthText(Number(months))}. Hoje,
                  aproximadamente <strong>{monthText(calculated)}</strong>.
                </>
              )}{" "}
              A data de nascimento ficará em branco.
            </small>
          )}
          {mode === "unknown" && (
            <small>
              Se souber a idade em meses, escolha “Idade aproximada”.
            </small>
          )}
        </fieldset>
        {(["breed", "category"] as const).map((k) => (
          <label key={k}>
            {k === "breed" ? "Raça" : "Categoria"}
            <input
              name={k}
              maxLength={80}
              defaultValue={initial[k] ?? ""}
              list={k}
            />
            <datalist id={k}>
              {options(animals.map((a) => a.record?.[k])).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
          </label>
        ))}
        <label>
          Fase produtiva
          <select name="phase" defaultValue={initial.phase ?? ""}>
            <option value="">Não informada</option>
            {phases.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Origem
          <input
            name="origin"
            defaultValue={initial.origin ?? ""}
            maxLength={120}
            placeholder="Nascimento, compra ou outra"
          />
        </label>
        {!batch &&
          (["sire", "dam"] as const).map((k) => (
            <label key={k}>
              {k === "sire" ? "Pai" : "Mãe"}
              <select name={k} defaultValue={initial[k] ?? ""}>
                <option value="">Desconhecido</option>
                {animals
                  .filter(
                    (a) =>
                      a.id !== animal?.id &&
                      a.sex === (k === "sire" ? "M" : "F"),
                  )
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} · {a.id.slice(-8)}
                    </option>
                  ))}
              </select>
            </label>
          ))}
      </div>
      {issue && <p role="alert">{issue}</p>}
      <button className="primary" disabled={busy}>
        <Check />
        {demo
          ? animal
            ? "Simular alterações"
            : batch
              ? "Simular cadastro coletivo"
              : "Simular cadastro"
          : animal
            ? "Salvar alterações"
            : batch
              ? "Cadastrar grupo"
              : "Cadastrar no aparelho"}
      </button>
    </form>
  );
}
