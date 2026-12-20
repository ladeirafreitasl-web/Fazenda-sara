// Exemplos sintéticos. Não representam registros da propriedade.
export const phases = [
  ["Cria", 216],
  ["Recria", 168],
  ["Engorda", 96],
] as const;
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
