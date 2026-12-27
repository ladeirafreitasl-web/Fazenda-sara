import type { PanelTotals } from "./herd";
export type Area = "Visão geral" | "Rebanho" | "Caderno de campo";
export interface FieldShell {
  area: Area;
  navigate: (area: Area) => void;
  controls: HTMLElement | null;
  preview: boolean;
  onConfirmed: (summary?: PanelTotals) => void;
}
export interface FieldProps {
  shell?: FieldShell;
}
