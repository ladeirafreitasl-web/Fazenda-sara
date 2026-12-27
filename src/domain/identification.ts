import { recordInput, type Snapshot, type IdentityChange } from "./field";
export const typeNames = {
  ear_tag: "Brinco",
  electronic: "Brinco eletrônico",
  chip: "Chip RFID",
  alternative: "Alternativa",
};
export const identityLabels = {
  assign: "Inclusão",
  replace: "Substituição",
  lost: "Perda",
  damaged: "Dano",
  primary: "Definição de principal",
};
// Entrada comum para digitação e futura leitura. Nunca converter códigos em números.
export function identifier(input: string) {
  const code = input.trim();
  if (/[^A-Za-z0-9_-]/.test(code)) return null;
  const parsed = recordInput.shape.tag.safeParse(code.toUpperCase());
  return parsed.success ? parsed.data : null;
}
export function describeChange(c: IdentityChange) {
  return [
    typeNames[c.type],
    [c.previous, c.value].filter(Boolean).join(" → "),
  ].join(" · ");
}
// A escolha explícita acompanha substituições do mesmo tipo, até perda ou dano.
// Em fichas antigas, manter o brinco visual como preferência de exibição.
export function principalTags(view: Snapshot) {
  const preferred = new Map<string, IdentityChange["type"]>();
  for (const e of view.identity_events ?? []) {
    if (e.action === "primary") preferred.set(e.animal_id, e.type);
    if (
      (e.action === "lost" || e.action === "damaged") &&
      preferred.get(e.animal_id) === e.type
    )
      preferred.delete(e.animal_id);
  }
  const result = new Map<string, Snapshot["tags"][number]>();
  for (const tag of view.tags) {
    if (tag.until) continue;
    const current = result.get(tag.animal_id);
    const choice = preferred.get(tag.animal_id);
    if (
      !current ||
      tag.kind === choice ||
      (current.kind !== choice && tag.kind === "ear_tag")
    )
      result.set(tag.animal_id, tag);
  }
  return result;
}
