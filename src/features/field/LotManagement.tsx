import { useState } from "react";
import {
  ArrowRightLeft,
  Archive,
  ArchiveRestore,
  Check,
  FileText,
  PenLine,
  Clock,
} from "lucide-react";
import { type Scope } from "@/domain/field";
import {
  lotActions,
  lotKeys,
  lotLabelsByField,
  lotChange,
  lotNameIssue,
  phases,
  type Lot,
  type LotChange,
} from "@/domain/lot";
import type { Payload } from "@/data/local/vault";
import {
  blockedLot,
  canChange,
  checkChange,
  closeIssue,
  pendingLot,
} from "@/sync/lot";
import type { Save } from "./AnimalForm";
import { movementClock } from "./fieldFormat";
import { date } from "./herd";

export function lotClock(zone?: string) {
  const clock = movementClock(zone);
  return {
    label: clock.label,
    stamp: (v: string) => date(clock.day(v)) + " às " + clock.time(v),
  };
}
export function author(id: string | null | undefined, s: Scope) {
  return id === s.actor_id ? "Você" : (id ?? "Não disponível");
}
type Props = {
  lot: Lot;
  lots: Lot[];
  scope: Scope;
  data: Payload;
  save: Save;
  busy: boolean;
  timeZone?: string;
  demoSync?: () => void;
  demoOnline?: boolean;
  startGroup?: () => void;
};
export function LotManagement({
  lot,
  lots,
  scope,
  data,
  save,
  busy,
  timeZone,
  demoSync,
  demoOnline,
  startGroup,
}: Props) {
  const [mode, setMode] = useState<LotChange["action"]>();
  const [error, setError] = useState("");
  const blocked = blockedLot(data, lot);
  const pending = pendingLot(data, lot.id);
  const creating = data.outbox.some(
    (c) => c.kind === "lots" && c.data.id === lot.id,
  );
  const { stamp, label } = lotClock(timeZone);
  const change = lot.active ? "close" : "reopen";
  const closing = change === "close";
  const canEdit = canChange(scope, "edit"),
    canTransition = canChange(scope, change);
  const impediment = canTransition
    ? closing
      ? closeIssue(data, lot.id)
      : lotNameIssue(lot, lot.name, lots)
    : undefined;
  const action = closing ? "Encerrar lote" : "Reativar lote";
  function show(next?: LotChange["action"]) {
    setMode(next);
    setError("");
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const read = (k: string) =>
      String(form.get(k) ?? "")
        .trim()
        .replace(/[\r\n]+/g, " ") || null;
    const change = lotChange.safeParse({
      id: lot.id,
      base_version: lot.version,
      action: mode,
      ...(mode === "edit"
        ? { detail: Object.fromEntries(lotKeys.map((k) => [k, read(k)])) }
        : { reason: read("reason"), confirmed: form.has("confirm") }),
    });
    if (!change.success)
      return setError(
        mode === "edit"
          ? "Confira o nome e os campos preenchidos."
          : "Informe a justificativa e confirme a operação.",
      );
    const issue = checkChange(data, change.data, lots);
    if (issue) return setError(issue);
    save([{ kind: "lot_change", data: change.data }]);
  }
  const editing = mode === "edit";
  const sending = !!mode && !blocked;
  return (
    <div className="lot-management">
      {!sending && (
        <div className="lot-toolbar">
          <details className="lot-card">
            <summary>
              <FileText /> Dados do lote
            </summary>
            <dl className="facts">
              <div>
                <dt>Código permanente</dt>
                <dd>{lot.code}</dd>
              </div>
              <div>
                <dt>Versão confirmada</dt>
                <dd>{lot.version ?? "Indisponível"}</dd>
              </div>
              {lotKeys
                .filter((k) => k !== "name")
                .map((k) => (
                  <div key={k}>
                    <dt>{lotLabelsByField[k]}</dt>
                    <dd>{lot[k] ?? "Não informado"}</dd>
                  </div>
                ))}
              <div>
                <dt>Abertura</dt>
                <dd>{lot.opened_at ? stamp(lot.opened_at) : "Indisponível"}</dd>
              </div>
              {lot.closed_at && (
                <div>
                  <dt>Encerramento</dt>
                  <dd>{stamp(lot.closed_at)}</dd>
                </div>
              )}
              <div className="lot-wide">
                <dt>Identificador permanente</dt>
                <dd>{lot.id}</dd>
              </div>
            </dl>
            <small>{label}</small>
          </details>
          {!blocked && (canEdit || canTransition || startGroup) && (
            <div className="actions">
              {startGroup && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={startGroup}
                >
                  <ArrowRightLeft />
                  Movimentação coletiva
                </button>
              )}
              {canEdit && (
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => show("edit")}
                >
                  <PenLine />
                  Editar lote
                </button>
              )}
              {canTransition && (
                <button
                  disabled={busy}
                  className={closing ? "outline critical" : "outline"}
                  onClick={() => show(change)}
                >
                  {closing ? <Archive /> : <ArchiveRestore />}
                  {action}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {demoSync && creating && (
        <button className="outline" disabled={!demoOnline} onClick={demoSync}>
          Simular confirmação
        </button>
      )}
      {pending ? (
        <div className="notice lot-pending" data-tone="warning" role="status">
          <b>
            <Clock />
            {lotActions[pending.data.action]} pendente
          </b>
          <p>
            {demoSync ? "Simulação em memória." : "Salvo neste aparelho."} O
            lote continua com os dados confirmados até a sincronização.
          </p>
          {pending.data.action === "edit" ? (
            <dl>
              {lotKeys
                .filter(
                  (k) =>
                    pending.data.action === "edit" &&
                    pending.data.detail[k] !== lot[k],
                )
                .map((k) => (
                  <div key={k}>
                    <dt>{lotLabelsByField[k]}</dt>
                    <dd>
                      {pending.data.action === "edit" &&
                        (pending.data.detail[k] ?? "—")}
                    </dd>
                  </div>
                ))}
            </dl>
          ) : (
            <p>Justificativa · {pending.data.reason}</p>
          )}
          {demoSync && (
            <button
              className="outline"
              disabled={!demoOnline}
              onClick={demoSync}
            >
              Simular confirmação
            </button>
          )}
        </div>
      ) : (
        blocked && (
          <p className="notice" data-tone="warning">
            {blocked}
          </p>
        )
      )}
      {sending && (
        <section className="sheet lot-editor">
          <h2>{editing ? "Editar lote" : action}</h2>
          <small>
            {lot.code} · Versão {lot.version} ·{" "}
            {lot.active ? "Ativo" : "Encerrado"}
          </small>
          {!editing && impediment ? (
            <>
              <p className="notice" data-tone="warning" role="status">
                {impediment}
              </p>
              {closing && (
                <p>
                  Confira os animais e as movimentações. Nenhum vínculo será
                  removido automaticamente.
                </p>
              )}
              <button className="outline" onClick={() => show()}>
                Voltar à visão geral
              </button>
            </>
          ) : (
            <form className="lot-change" onSubmit={submit}>
              {editing ? (
                <>
                  <div className="fields">
                    <label>
                      Nome do lote
                      <input
                        required
                        name="name"
                        maxLength={100}
                        defaultValue={lot.name}
                      />
                    </label>
                    <label>
                      Finalidade produtiva
                      <input
                        name="purpose"
                        maxLength={80}
                        defaultValue={lot.purpose ?? ""}
                      />
                    </label>
                    <label>
                      Categoria do lote
                      <input
                        name="category"
                        maxLength={80}
                        defaultValue={lot.category ?? ""}
                      />
                    </label>
                    <label>
                      Fase do lote
                      <select name="phase" defaultValue={lot.phase ?? ""}>
                        <option value="">Não informada</option>
                        {phases.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                    </label>
                    <label className="lot-wide">
                      Descrição
                      <input
                        name="description"
                        maxLength={180}
                        defaultValue={lot.description ?? ""}
                      />
                    </label>
                    <label className="lot-wide">
                      Observações
                      <textarea
                        name="notes"
                        rows={2}
                        maxLength={240}
                        defaultValue={lot.notes ?? ""}
                      />
                    </label>
                  </div>
                  <p className="notice">
                    A categoria e a fase do lote não alteram as fichas dos
                    animais.
                  </p>
                </>
              ) : (
                <>
                  <p className="notice">
                    {closing
                      ? "O lote está vazio. Depois da confirmação, ele sairá dos destinos de movimentação. O histórico ficará disponível."
                      : "O lote voltará a aceitar entradas após a confirmação. Os vínculos anteriores não serão restaurados."}
                  </p>
                  <label>
                    Justificativa
                    <textarea name="reason" rows={2} maxLength={240} required />
                  </label>
                  <label>
                    <input name="confirm" type="checkbox" required />
                    Confirmo {closing
                      ? "o encerramento"
                      : "a reativação"} de {lot.code} · {lot.name}
                  </label>
                </>
              )}
              <small>A operação ficará pendente até a sincronização.</small>
              {error && (
                <p className="notice" role="alert">
                  {error}
                </p>
              )}
              <div className="actions">
                <button
                  type="submit"
                  className={mode === "close" ? "critical primary" : "primary"}
                  disabled={busy}
                >
                  <Check />
                  {editing
                    ? "Salvar alterações"
                    : closing
                      ? "Confirmar encerramento"
                      : "Confirmar reativação"}
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => show()}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
