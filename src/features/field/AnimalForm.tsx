import { identifier } from "@/domain/identification";
import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Cattle, RanchGate } from "@/components/FarmIcons";
import { phases, recordInput } from "../../domain/field";
import type { Entry } from "../../sync/field";
import { day, recordOf, type Animal, options } from "./herd";

export type Save = (entries: Entry[]) => void;
export function AnimalForm({
  animal,
  animals,
  save,
  tags,
  reserved,
  busy,
}: {
  animal?: Animal;
  animals: Animal[];
  save: Save;
  tags: boolean;
  reserved?: Set<string>;
  busy: boolean;
}) {
  const [batch, setBatch] = useState(false);
  const [issue, setIssue] = useState("");
  const [text, setText] = useState("");
  const initial = recordOf(animal);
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
    const birth = field("born"),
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
        born_on: field("born"),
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
    <form className="sheet" onSubmit={submit}>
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
        <label>
          Nascimento
          <input
            type="date"
            name="born"
            max={day()}
            defaultValue={initial.born_on ?? ""}
          />
        </label>
        <label>
          Entrada no rebanho
          <input
            type="date"
            name="entered"
            max={day()}
            required
            defaultValue={initial.entered_on}
          />
        </label>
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
        {animal
          ? "Salvar alterações"
          : batch
            ? "Cadastrar grupo"
            : "Cadastrar no aparelho"}
      </button>
    </form>
  );
}
