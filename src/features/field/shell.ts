export type Area = "Visão geral" | "Rebanho" | "Caderno de campo";
export interface FieldShell {
  area: Area;
  navigate: (area: Area) => void;
  controls: HTMLElement | null;
  preview: boolean;
}
export interface FieldProps {
  shell?: FieldShell;
}
