import {
  canStore,
  type Scope,
  type Snapshot,
  type Command,
} from "@/domain/field";
import {
  typeNames,
  describeChange,
  identityLabels,
} from "@/domain/identification";
import { subjects, isGroup } from "@/sync/group";
import type { Payload } from "@/data/local/vault";
import { validReadings, weightIndex } from "./lotIndicators";
import { gainText, kg, lotLabels } from "./fieldFormat";
import { birthText, date, sexName } from "./herd";

export function performanceFor(
  weights: Snapshot["weights"],
  id: string,
  now = Date.now(),
) {
  const points = validReadings(
    weightIndex(
      weights.filter((w) => w.animal_id === id),
      now,
    ).get(id),
  ).map(([day, r]) => ({
    day,
    at: new Date(r.at).toISOString(),
    grams: r.grams!,
  }));
  const [last, prior] = points;
  const days = prior ? last.day - prior.day : null;
  const delta = prior ? (last.grams - prior.grams) / 1000 : null;
  const gain =
    days && prior ? (last.grams - prior.grams) / (1000 * days) : null;
  return { points, last, prior, days, delta, gain };
}
export type Performance = ReturnType<typeof performanceFor>;
export const daily = (p: Performance) =>
  p.gain === null ? "Indisponível" : gainText(p.gain) + " kg/dia";
export const period = (p: Performance) =>
  p.prior
    ? date(p.prior.at) +
      " a " +
      date(p.last.at) +
      " · " +
      p.days +
      (p.days === 1 ? " dia" : " dias") +
      " (UTC)"
    : "São necessárias duas datas válidas.";
export const reading = (p: Performance["last"] | undefined) =>
  p ? kg(p.grams / 1000) + " kg" : "Sem pesagem";

type Event = {
  at: string;
  title: string;
  info: string;
  actor?: string | null;
  status: "Confirmado" | "Pendente" | "Conflito";
};
type RecordRow = Snapshot["records"][number];
const fields = {
  breed: "Raça",
  category: "Categoria",
  phase: "Fase",
  origin: "Origem",
  sex: "Sexo",
  entered_on: "Entrada",
  sire: "Pai",
  dam: "Mãe",
};
function changes(r: RecordRow, before?: RecordRow) {
  const pairs: string[] = [];
  if (before && birthText(before) !== birthText(r))
    pairs.push(
      "Nascimento e idade · " + birthText(before) + " → " + birthText(r),
    );
  for (const k of Object.keys(fields) as (keyof typeof fields)[]) {
    const format = (v: string | null) =>
      !v ? "—" : k === "sex" ? sexName(v) : k.endsWith("_on") ? date(v) : v;
    if (before && r[k] !== before[k])
      pairs.push(fields[k] + " · " + format(before[k]) + " → " + format(r[k]));
  }
  return pairs.join(" • ") || "Versão " + r.version;
}
function proposal(c: Command) {
  switch (c.kind) {
    case "identifications":
      return identityLabels[c.data.action] + " · " + describeChange(c.data);
    case "weights":
      return "Pesagem · " + kg(Number(c.data.weight_kg)) + " kg";
    case "group_move":
      return "Movimentação coletiva · " + c.op_id + " · " + c.data.reason;
    case "movements":
      return "Movimentação · " + c.data.reason;
    case "edit":
      return "Alteração cadastral";
    case "exit":
      return "Saída · " + c.data.reason;
    default:
      return "Cadastro";
  }
}
export function individualHistory(
  id: string,
  view: Snapshot,
  scope: Scope,
  data: Payload,
) {
  const rows: Event[] = [];
  const pending = new Map(
    data.outbox
      .filter((c) => subjects(c).includes(id))
      .map((c) => [c.data.id, c]),
  );
  const ops = new Map(
    data.outbox
      .filter((c) => subjects(c).includes(id))
      .map((c) => [c.op_id, c]),
  );
  const add = (
    at: string,
    title: string,
    info: string,
    actor: string | null | undefined,
    local?: Command,
  ) => {
    rows.push({
      at,
      title,
      info,
      actor: local?.actor_id ?? actor,
      status: local ? "Pendente" : "Confirmado",
    });
  };
  const records = view.records.filter((r) => r.animal_id === id);
  records.forEach((r, i) => {
    const local = ops.get(r.op_id);
    if (r.action === "register")
      add(
        r.at,
        "Cadastro e entrada",
        [
          "Entrada em " + date(r.entered_on),
          "Nascimento · " + birthText(r),
          r.origin,
          r.category,
          r.phase,
        ]
          .filter(Boolean)
          .join(" · "),
        r.actor_id,
        local,
      );
    if (r.action === "edit")
      add(
        r.at,
        "Alteração cadastral",
        changes(r, records[i - 1]),
        r.actor_id,
        local,
      );
    if (r.action === "exit")
      add(
        r.at,
        "Saída do rebanho",
        date(r.exit_on) + " · " + r.reason,
        r.actor_id,
        local,
      );
  });
  if (canStore(scope, "identifications")) {
    const linked = new Set<string>();
    for (const e of view.identity_events ?? []) {
      if (e.animal_id !== id) continue;
      linked.add(e.op_id);
      add(
        e.at,
        identityLabels[e.action],
        describeChange(e),
        e.actor_id,
        ops.get(e.op_id),
      );
    }
    const ended = new Map(
      view.tags
        .filter((t) => t.animal_id === id && t.until)
        .map((t) => [t.kind + t.until, t.value]),
    );
    for (const t of view.tags) {
      if (t.animal_id !== id || (t.op_id && linked.has(t.op_id))) continue;
      const previous = ended.get(t.kind + t.since);
      add(
        t.since,
        previous ? "Substituição" : "Identificação",
        typeNames[t.kind] +
          " · " +
          (previous ? previous + " → " : "") +
          t.value,
        t.actor_id,
        t.op_id ? ops.get(t.op_id) : undefined,
      );
    }
  }
  if (canStore(scope, "weights"))
    for (const w of view.weights) {
      if (w.animal_id === id)
        add(
          w.occurred_at,
          "Pesagem",
          kg(Number(w.weight_kg)) + " kg",
          w.actor_id,
          pending.get(w.id),
        );
    }
  if (canStore(scope, "lots") && canStore(scope, "movements")) {
    const lot = lotLabels(view.lots);
    const groupIds = new Set(view.groups?.map((g) => g.id));
    for (const c of data.outbox)
      if (isGroup(c)) {
        const member = c.data.members.find((m) => m.animal_id === id);
        if (member)
          add(
            c.occurred_at,
            "Movimentação coletiva",
            lot(member.from_lot_id) +
              " → " +
              lot(c.data.to_lot_id) +
              " · " +
              c.data.reason +
              " · " +
              c.op_id,
            c.actor_id,
            c,
          );
      }
    for (const m of view.moves)
      if (m.animal_id === id)
        add(
          m.at,
          groupIds.has(m.id)
            ? "Movimentação coletiva · " + m.id
            : "Movimentação",
          lot(m.from_lot_id) + " → " + lot(m.to_lot_id) + " · " + m.reason,
          m.actor_id,
          pending.get(m.id),
        );
  }
  const seen = new Set<string>();
  for (const item of [...(data.reviews ?? []), ...data.conflicts]) {
    const c = item.command;
    if (!subjects(c).includes(id) || seen.has(c.op_id)) continue;
    seen.add(c.op_id);
    if ("decision" in item && item.decision) continue;
    if (
      (c.kind === "identifications" && !canStore(scope, "identifications")) ||
      (c.kind === "weights" && !canStore(scope, "weights")) ||
      ((c.kind === "movements" || isGroup(c)) &&
        (!canStore(scope, "lots") || !canStore(scope, "movements")))
    )
      continue;
    rows.push({
      at: c.occurred_at,
      title: "Proposta não aplicada",
      info: proposal(c) + " · Consulte a central.",
      status: "Conflito",
      actor: c.actor_id,
    });
  }
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
