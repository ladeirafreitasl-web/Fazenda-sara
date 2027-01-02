import { lotActions, lotKeys, lotLabelsByField } from "@/domain/lot";
import {
  typeNames,
  describeChange,
  identityLabels,
  principalTags,
} from "@/domain/identification";
import * as Dialog from "@radix-ui/react-dialog";
import { useState } from "react";
import {
  ChevronDown,
  Check,
  CloudOff,
  CloudCheck,
  RefreshCw,
  X,
} from "lucide-react";
import type { Payload } from "@/data/local/vault";
import type { Command, Review, Scope, Snapshot } from "@/domain/field";
import { target } from "@/sync/field";
import { kg, integer, lotLabels, movementClock } from "./fieldFormat";
import { birthText, date, sexName } from "./herd";
import "./sync-center.css";

const labels: Record<Command["kind"], string> = {
  identifications: "Identificação",
  animals: "Cadastro",
  register: "Cadastro",
  edit: "Edição da ficha",
  exit: "Baixa",
  movements: "Movimentação",
  group_move: "Movimentação coletiva",
  weights: "Pesagem",
  lots: "Cadastro de lote",
  lot_change: "Alteração de lote",
};
const reasons: Record<string, string> = {
  group_member:
    "Um ou mais animais mudaram de ficha ou de origem. Nenhum integrante foi movimentado.",
  group_time:
    "A data é incompatível com uma entrada, uma movimentação anterior ou o ciclo do destino.",
  group_roster:
    "A composição da origem mudou. Reveja os integrantes do lote inteiro.",
  group_destination:
    "O destino foi alterado ou encerrado. Nenhum integrante foi movimentado.",
  group_limit: "A movimentação excederia o limite de histórico da cópia.",
  lot_occupied: "O lote recebeu animais. Confira os vínculos em Movimentações.",
  lot_name: "Outro lote ativo já utiliza este nome.",
  lot_state:
    "A situação do lote mudou ou a data é incompatível com o histórico.",
  version: "O registro foi alterado em outro aparelho ou encerrado.",
  integrity: "O dado não é compatível com os registros confirmados.",
  dependency: "Esta operação depende de outra proposta que não foi confirmada.",
  reused_id:
    "O identificador foi usado com outro conteúdo. Encaminhe para verificação de segurança.",
  before_birth: "A data informada é anterior ao nascimento.",
};
const short = (id: string) => id.slice(0, 8).toUpperCase();
export function openReviews(data: Payload) {
  const items = (data.reviews ?? []).filter((item) => !item.decision);
  const ids = new Set(items.map((item) => item.command.op_id));
  const local = data.conflicts.filter(({ command }) => !ids.has(command.op_id));
  return [...items, ...local];
}
type Issue = ReturnType<typeof openReviews>[number];
function compare(cmd: Command, base: Snapshot, stamp: (at: string) => string) {
  const id = target(cmd);
  const a = base.animals.find((animal) => animal.id === id);
  const record = base.records
    .slice()
    .reverse()
    .find((r) => r.animal_id === id);
  const tag = base.tags.find(
    (t) => t.animal_id === id && !t.until && t.kind === "ear_tag",
  );
  const name = principalTags(base).get(id)?.value ?? short(id);
  const label = lotLabels(base.lots);
  const rows: [string, string, string][] = [];
  let reason = "";
  const row = (key: string, local?: string | null, remote?: string | null) =>
    rows.push([key, local || "—", remote || "Sem informação"]);
  if (cmd.kind === "group_move") {
    const d = cmd.data;
    const latest = new Map(base.moves.map((m) => [m.animal_id, m.to_lot_id]));
    const animals = new Map(base.animals.map((a) => [a.id, a]));
    const tags = principalTags(base);
    const lot = base.lots.find((l) => l.id === d.to_lot_id);
    row(
      "Destino",
      label(d.to_lot_id),
      !d.to_lot_id
        ? "Sem lote"
        : !lot
          ? "Indisponível"
          : lot.active
            ? "Ativo · v" + lot.version
            : "Encerrado",
    );
    row("Motivo", d.reason, "—");
    if (d.notes) row("Observações", d.notes, "—");
    for (const m of d.members) {
      const animal = animals.get(m.animal_id);
      row(
        [tags.get(m.animal_id)?.value, m.animal_id].filter(Boolean).join(" · "),
        label(m.from_lot_id) + " · v" + m.base_version,
        animal?.status === "active"
          ? label(latest.get(m.animal_id) ?? null) + " · v" + animal.version
          : "Inativo ou indisponível",
      );
    }
    return { rows, name: short(id), reason };
  }
  if (cmd.kind === "lot_change") {
    const lot = base.lots.find((l) => l.id === id),
      d = cmd.data;
    row(
      "Operação",
      lotActions[d.action],
      lot ? (lot.active ? "Ativo" : "Encerrado") : null,
    );
    row("Versão", d.base_version, lot?.version);
    if (d.action === "edit") {
      for (const key of lotKeys)
        row(lotLabelsByField[key], d.detail[key], lot?.[key]);
    } else row("Justificativa", d.reason, "—");
    return { rows, name: label(id), reason };
  }
  if (cmd.kind === "lots") {
    const l = base.lots.find((l) => l.code === cmd.data.code);
    row("Lote", cmd.data.code + " · " + cmd.data.name, l ? label(l.id) : null);
    if (l) reason = "O código já identifica outro lote.";
    return { rows, name: cmd.data.code, reason };
  }
  const version = "base_version" in cmd.data ? cmd.data.base_version : null;
  if (version) row("Versão", version, a?.version);
  if (cmd.kind === "identifications") {
    const d = cmd.data;
    const current = base.tags.find(
      (t) => t.animal_id === id && t.kind === d.type && !t.until,
    );
    const used = d.value && base.tags.find((t) => t.value === d.value);
    row(
      identityLabels[d.action],
      describeChange(d),
      typeNames[d.type] +
        " · " +
        (current?.value ?? "Sem identificação vigente"),
    );
    if (used)
      reason =
        "Este código já consta na identificação ou no histórico da propriedade.";
    else if ((current?.value ?? null) !== d.previous)
      reason =
        "A identificação vigente mudou. Confira o animal pelo código permanente.";
  } else if (cmd.kind === "weights") {
    const latest = base.weights
      .filter((w) => w.animal_id === id)
      .sort((x, y) => Date.parse(y.occurred_at) - Date.parse(x.occurred_at))[0];
    row(
      "Peso",
      kg(Number(cmd.data.weight_kg)) + " kg",
      latest
        ? kg(Number(latest.weight_kg)) + " kg · " + stamp(latest.occurred_at)
        : null,
    );
    if (
      base.weights.some(
        (w) =>
          w.animal_id === id &&
          Date.parse(w.occurred_at) === Date.parse(cmd.occurred_at),
      )
    )
      reason =
        "Já existe uma pesagem nesse instante. Confira antes de lançar novamente.";
  } else if (cmd.kind === "movements") {
    const m = base.moves
      .slice()
      .reverse()
      .find((m) => m.animal_id === id);
    row(
      "Lote",
      label(cmd.data.from_lot_id) + " → " + label(cmd.data.to_lot_id),
      m ? label(m.to_lot_id) + " · " + stamp(m.at) : "Sem lote confirmado",
    );
    row("Motivo", cmd.data.reason, m?.reason);
    if ((m?.to_lot_id ?? null) !== cmd.data.from_lot_id)
      reason = "O animal não está mais na origem informada.";
    if (
      cmd.data.to_lot_id &&
      !base.lots.some((l) => l.id === cmd.data.to_lot_id && l.active)
    )
      reason = "O destino não está disponível como lote ativo.";
  } else {
    const d = cmd.data;
    row("Sexo", sexName(d.sex), a ? sexName(a.sex) : null);
    row("Nascimento e idade", birthText(d), a ? birthText(a) : null);
    if ("tag" in d) {
      const used =
        d.tag &&
        base.tags.find(
          (t) =>
            !t.until &&
            t.kind === "ear_tag" &&
            t.value === d.tag &&
            t.animal_id !== id,
        );
      if (used)
        reason =
          "Brinco em uso por outro animal. Confira a identificação no campo.";
      if (d.tag)
        row(
          "Brinco",
          d.tag,
          used ? "Em uso · " + short(used.animal_id) : tag?.value,
        );
      const keys = {
        breed: "Raça",
        category: "Categoria",
        phase: "Fase",
        origin: "Origem",
        sire: "Pai",
        dam: "Mãe",
        reason: "Motivo",
      };
      for (const key of Object.keys(keys) as (keyof typeof keys)[])
        if (d[key] || record?.[key]) row(keys[key], d[key], record?.[key]);
      row(
        "Entrada",
        date(d.entered_on),
        record ? date(record.entered_on) : null,
      );
      if (d.exit_on || record?.exit_on)
        row("Saída", date(d.exit_on), record ? date(record.exit_on) : null);
      if (record) row("Registro", stamp(cmd.occurred_at), stamp(record.at));
    }
  }
  if (a?.status === "closed")
    reason = "A ficha foi encerrada. Esta proposta não pode alterar o animal.";
  return { rows, name, reason };
}

export type Activity = { done: number; total: number };
interface Props {
  data: Payload;
  scope: Scope;
  timeZone?: string;
  title: string;
  active: boolean;
  close: () => void;
  online: boolean;
  connected: boolean;
  busy: boolean;
  editing: boolean;
  activity?: Activity;
  message: string;
  failure?: string;
  sync: () => void;
  keep: (item: Review, reason: string) => void;
  demo?: { reset: () => void; toggle: () => void };
}
export function SyncCenter({ active, close, ...props }: Props) {
  return (
    <Dialog.Root
      open={active}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content
          className="field-ui sync-center"
          aria-describedby={undefined}
        >
          <div className="sync-title">
            <div>
              <small>{props.title}</small>
              <Dialog.Title>Central de sincronização</Dialog.Title>
            </div>
            <Dialog.Close aria-label="Fechar central">
              <X />
            </Dialog.Close>
          </div>
          <ReviewPanel {...props} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function ReviewPanel({
  data,
  scope,
  timeZone,
  online,
  connected,
  busy,
  editing,
  activity,
  message,
  failure,
  sync,
  keep,
  demo,
}: Omit<Props, "active" | "close">) {
  const [limit, more] = useState(20);
  const [expanded, expand] = useState<string>();
  const clock = movementClock(timeZone);
  const stamp = (at: string) => date(clock.day(at)) + " · " + clock.time(at);
  const open = openReviews(data);
  const closed = data.reviews?.filter((r) => r.decision) ?? [];
  const rejected = open.filter((i) => i.reason === "reused_id");
  const review = open.filter((i) => i.reason !== "reused_id");
  const progress = activity
    ? activity.done < activity.total
      ? "Enviando " +
        integer(activity.done + 1) +
        " de " +
        integer(activity.total)
      : "Conferindo com o servidor…"
    : undefined;
  const canDecide =
    connected &&
    scope.owner &&
    !editing &&
    !busy &&
    !data.outbox.length &&
    !failure;
  const mainTags = principalTags(data.base);
  function item(issue: Issue) {
    const { command: c, reason, blocker } = issue;
    const active = expanded === c.op_id;
    const filed = "submitted" in issue;
    const facts = active ? compare(c, data.base, stamp) : null;
    const summary =
      c.kind === "group_move"
        ? integer(c.data.members.length) +
          " → " +
          lotLabels(data.base.lots)(c.data.to_lot_id)
        : c.kind === "lot_change"
          ? lotLabels(data.base.lots)(c.data.id)
          : mainTags.get(target(c))?.value;
    return (
      <article key={c.op_id} className="sync-issue">
        <button
          className="issue-toggle"
          aria-expanded={active}
          onClick={() => expand(active ? undefined : c.op_id)}
        >
          <span>
            <b>
              {c.kind === "lot_change"
                ? lotActions[c.data.action] + " de lote"
                : labels[c.kind]}{" "}
              ·{" "}
              {summary ?? (c.kind === "lots" ? c.data.code : short(target(c)))}
            </b>
            <small>
              {stamp(c.occurred_at)} ·{" "}
              {c.actor_id === scope.actor_id
                ? "Você"
                : "Autor " + short(c.actor_id)}
            </small>
          </span>
          <ChevronDown />
        </button>
        {facts && (
          <div className="sync-comparison">
            <p className="notice" data-tone="warning">
              {reason === "dependency" || reason === "reused_id"
                ? reasons[reason]
                : facts.reason ||
                  reasons[reason] ||
                  "Confira a divergência antes de decidir."}
            </p>
            <div className="comparison-head">
              <b>Proposta local</b>
              <b>Base confirmada</b>
            </div>
            {facts.rows.map(([key, local, remote]) => (
              <div className="compare-row" key={key}>
                <small>{key}</small>
                <span>{local}</span>
                <span>{remote}</span>
              </div>
            ))}
            <details>
              <summary>Rastreabilidade</summary>
              <p>Registro · {target(c)}</p>
              <p>Operação · {c.op_id}</p>
              <p>Autor · {c.actor_id}</p>
              <p>Aparelho · {c.device_id}</p>
              <p>Horário original · {c.occurred_at}</p>
              {blocker && <p>Dependência · {blocker}</p>}
              {filed && <p>Recebida em {stamp(issue.submitted)}</p>}
              <p>Revisão confirmada · {data.base.seq}</p>
            </details>
            {filed && scope.owner ? (
              <form
                key={data.base.seq}
                onSubmit={(e) => {
                  e.preventDefault();
                  const note = String(
                    new FormData(e.currentTarget).get("note"),
                  ).trim();
                  if (canDecide && note.length >= 5) keep(issue, note);
                }}
              >
                <p>
                  Manter a base confirmada arquiva esta proposta e registra sua
                  decisão. Os demais registros continuam em análise. Para
                  corrigir um dado, faça um novo lançamento após a conferência.
                </p>
                {!canDecide && (
                  <p className="notice">
                    Conclua a edição e sincronize com acesso online antes de
                    decidir.
                  </p>
                )}
                <label>
                  Motivo da decisão
                  <input
                    required
                    minLength={5}
                    maxLength={300}
                    pattern=".*\S.{3,}\S.*"
                    name="note"
                    disabled={!canDecide}
                  />
                </label>
                <div className="actions">
                  <button className="primary" disabled={!canDecide}>
                    <Check />
                    {demo ? "Simular decisão" : "Manter versão do servidor"}
                  </button>
                  <button
                    type="button"
                    className="outline"
                    onClick={() => expand(undefined)}
                  >
                    Revisar depois
                  </button>
                </div>
              </form>
            ) : (
              <p>
                {filed
                  ? "Somente a proprietária pode decidir online. A proposta já foi encaminhada."
                  : "Preservado no aparelho. Solicite conferência antes de continuar."}
              </p>
            )}
          </div>
        )}
      </article>
    );
  }
  return (
    <div className="sync-content">
      {demo && (
        <div className="sync-demo">
          <strong>Simulação isolada</strong>
          <span>As decisões duram até recarregar o arquivo.</span>
          <div className="actions">
            <button className="outline" onClick={demo.toggle}>
              {online ? "Simular sem rede" : "Simular reconexão"}
            </button>
            <button
              className="outline"
              onClick={() => {
                expand(undefined);
                demo.reset();
              }}
            >
              Restaurar cenários
            </button>
          </div>
        </div>
      )}
      <div className="sync-connection">
        <div>
          <b>
            {connected ? <CloudCheck /> : <CloudOff />}
            {connected ? "Online" : online ? "Acesso local" : "Sem conexão"}
          </b>
          <small>
            Última sincronização ·{" "}
            {data.lastSync
              ? stamp(new Date(data.lastSync).toISOString())
              : "Sem confirmação"}
          </small>
          <small>{clock.label}</small>
        </div>
        <button
          className="primary"
          disabled={busy || editing || !connected}
          onClick={sync}
        >
          <RefreshCw />
          Sincronizar
        </button>
      </div>
      {!connected && (
        <small>
          {online
            ? "Bloqueie o cofre e entre com seu código para renovar o acesso."
            : "As pendências ficam neste aparelho até a reconexão."}
        </small>
      )}
      {editing && <small>Conclua a edição antes de sincronizar.</small>}
      <div role="status" aria-live="polite">
        {progress || failure || message}
      </div>
      <dl className="sync-stats">
        {[
          [data.confirmed ?? 0, "Sincronizadas"],
          [data.outbox.length, "Pendentes"],
          [review.length, "Conflitos"],
        ].map(([n, label]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{integer(Number(n))}</dd>
          </div>
        ))}
      </dl>
      {rejected.length > 0 && (
        <section>
          <h3>Bloqueadas por segurança</h3>
          {rejected.map(item)}
        </section>
      )}
      <section>
        <h3>Para conferir</h3>
        {review.length === 0 ? (
          <small>Nenhum conflito em aberto.</small>
        ) : (
          review.slice(0, limit).map(item)
        )}
      </section>
      {data.outbox.length > 0 && (
        <details>
          <summary>Fila deste aparelho ({integer(data.outbox.length)})</summary>
          {data.outbox.slice(0, limit).map((c, i) => (
            <p key={c.op_id}>
              {activity?.done === i
                ? "Em processamento"
                : c.depends_on
                  ? "Aguarda operação anterior"
                  : "Pendente"}{" "}
              ·{" "}
              {c.kind === "lot_change"
                ? lotActions[c.data.action] + " de lote"
                : labels[c.kind]}{" "}
              · {short(target(c))} · {stamp(c.occurred_at)}
            </p>
          ))}
        </details>
      )}
      {closed.length > 0 && (
        <details>
          <summary>Decisões registradas ({integer(closed.length)})</summary>
          {closed.slice(0, limit).map((r) => (
            <article className="decision" key={r.command.op_id}>
              <b>{labels[r.command.kind]} · mantida a base confirmada</b>
              <p>{r.decision!.note}</p>
              <small>
                Responsável · {r.decision!.by} · {stamp(r.decision!.at)} ·
                Revisão {r.decision!.seq}
              </small>
              <small>
                Autor · {r.command.actor_id} · {stamp(r.command.occurred_at)}
              </small>
              <small>Operação original · {r.command.op_id}</small>
              <details>
                <summary>Ver proposta original</summary>
                <pre>{JSON.stringify(r.command.data, null, 2)}</pre>
              </details>
            </article>
          ))}
        </details>
      )}
      <details>
        <summary>Recibos recentes deste aparelho</summary>
        {!data.recent?.length && <small>Nenhum recibo local disponível.</small>}
        {data.recent?.map((r) => (
          <p key={r.op}>
            {labels[r.kind as Command["kind"]]} · {stamp(r.at)} · Revisão{" "}
            {r.seq}
            <small>{r.op}</small>
          </p>
        ))}
        <small>Até 50 recibos locais. A contagem começa com esta versão.</small>
      </details>
      {Math.max(review.length, closed.length, data.outbox.length) > limit && (
        <button className="outline" onClick={() => more(limit + 20)}>
          Ver mais registros
        </button>
      )}
    </div>
  );
}
