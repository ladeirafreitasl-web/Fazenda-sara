import { expect, it } from "vitest";
import { currentMonths, type Birth } from "@/domain/birth";
import { recordInput, commandSchema, snapshotSchema } from "@/domain/field";
import { ageText, birthText, herd, recordOf } from "@/features/field/herd";
import { daily, performanceFor, reading } from "@/features/field/profileData";
import { demoBase } from "@/features/dashboard/demoHerd";

const ref = {
  born_on: null,
  date_precision: "approximate",
  age_reference_on: "2025-11-15",
  approx_age_months: 12,
} satisfies Birth;
it("calcula meses inteiros com virada do ano e referência original imutável", () => {
  expect(currentMonths(ref, "2025-11-14")).toBeNull();
  expect(currentMonths(ref, "2025-11-15")).toBe(12);
  expect(currentMonths(ref, "2026-01-14")).toBe(13);
  expect(currentMonths(ref, "2026-01-15")).toBe(14);
  expect(currentMonths({ ...ref, approx_age_months: 0 }, "2025-11-15")).toBe(0);
  expect(birthText(ref)).toBe("Idade aproximada · 12 meses em 15/11/2025");
  expect(
    currentMonths({ born_on: null, date_precision: "unknown" }, "2026-01-15"),
  ).toBeNull();
  expect(currentMonths({ born_on: "2024-02-29" }, "2025-02-28")).toBe(11);
});
it("distingue idade, estimativa com data e datas antigas na mesma listagem", () => {
  const base = structuredClone(demoBase);
  const fields: Birth[] = [
    ref,
    { born_on: "2025-12-15", date_precision: "estimated" },
    { born_on: "2025-12-15", date_precision: "exact" },
    { born_on: null },
    { born_on: "2024-12-15" },
  ];
  fields.forEach((b, i) => Object.assign(base.animals[i], b));
  const list = herd(snapshotSchema.parse(base), "2026-01-15");
  expect(list.slice(0, 5).map(ageText)).toEqual([
    "≈ 14 meses",
    "≈ 1 mês",
    "1 mês",
    "Idade desconhecida",
    "13 meses",
  ]);
  expect(recordOf(list[0])).toMatchObject(ref);
  expect(recordOf(list[4])).not.toHaveProperty("date_precision");
  expect(birthText(list[4])).toBe("15/12/2024 · precisão não informada");
});
it("bloqueia entradas inválidas ou ambíguas antes de enfileirar", () => {
  const input = { ...recordOf(), entered_on: "2026-02-12", ...ref };
  expect(recordInput.safeParse(input).success).toBe(true);
  for (const changes of [
    { approx_age_months: -1 },
    { approx_age_months: 2.5 },
    { age_reference_on: "2025-02-29" },
    { age_reference_on: null },
    { approx_age_months: null },
    { born_on: "2025-01-01" },
    { date_precision: "exact" },
    { date_precision: "unknown" },
  ]) {
    expect(recordInput.safeParse({ ...input, ...changes }).success).toBe(false);
  }
});
it("lê um comando anterior sem acrescentar precisão nem mudar op_id ou dependência", () => {
  const id = () => crypto.randomUUID();
  const cmd = {
    schema_version: 1,
    actor_id: id(),
    property_id: id(),
    device_id: id(),
    access_revision: "1.1.1",
    op_id: id(),
    depends_on: id(),
    occurred_at: new Date().toISOString(),
    kind: "edit",
    data: { ...recordOf(), born_on: "2024-02-29", id: id(), base_version: "2" },
  };
  expect(commandSchema.parse(cmd)).toEqual(cmd);
});
it("mostra o grama sem arredondar antecipadamente, preservando zero, sinais e dias UTC", () => {
  const rows = ["310.249", "310.250"].map((weight_kg, i) => ({
    weight_kg,
    id: String(i),
    animal_id: "a",
    occurred_at: "2026-01-0" + (1 + i * 2) + "T12:00:00Z",
  }));
  const calc = () => performanceFor(rows, "a", Date.UTC(2026, 1));
  expect(reading(calc().prior)).toBe("310,249 kg");
  expect(reading(calc().last)).toBe("310,25 kg");
  expect(calc().delta).toBe(0.001);
  expect(calc().gain).toBe(0.0005);
  expect(daily(calc())).toBe("0,001 kg/dia");
  rows[1].occurred_at = "2026-01-05T12:00:00Z";
  expect(daily(calc())).toBe("< 0,001 kg/dia");
  rows[1].weight_kg = "310.248";
  expect(daily(calc())).toBe("> −0,001 kg/dia");
  rows[1].weight_kg = "310.249";
  expect(daily(calc())).toBe("0,000 kg/dia");
  expect(daily(performanceFor(rows.slice(0, 1), "a"))).toBe("Indisponível");
});
