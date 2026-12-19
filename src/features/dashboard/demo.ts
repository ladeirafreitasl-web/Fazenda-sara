// Exemplos sintéticos. Não representam registros da propriedade.
export const phases = [
  { name: "Cria", count: 216, color: "var(--color-primary)" },
  { name: "Recria", count: 168, color: "var(--color-foreground)" },
  { name: "Engorda", count: 96, color: "var(--color-sand)" },
];
export const total = phases.reduce((sum, phase) => sum + phase.count, 0);
export const lots = 12;
export const tasks = [
  { id: "weigh", title: "Pesagem do lote 04", area: "Manejo", time: "08:00" },
  {
    id: "pasture",
    title: "Rotação de pastagem",
    area: "Pastagens",
    time: "10:30",
  },
  {
    id: "health",
    title: "Revisão das fichas sanitárias",
    area: "Sanidade",
    time: "14:00",
  },
  {
    id: "feed",
    title: "Conferência de suplementos",
    area: "Nutrição",
    time: "16:00",
  },
];
