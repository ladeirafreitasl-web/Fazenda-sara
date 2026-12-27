import { demoBase } from "./demoHerd";
import { panelTotals } from "../field/herd";
// Exemplos sintéticos. Não representam registros da propriedade.
export const demoTotals = panelTotals(demoBase, true);
export const tasks = [
  {
    id: "weigh",
    title: `Pesagem do lote ${demoBase.lots[0].code}`,
    area: "Manejo",
    time: "08:00",
  },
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
