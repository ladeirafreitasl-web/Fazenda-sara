import { FileText, History, MoveRight, Tag } from "lucide-react";
import { Weighing, Cattle } from "@/components/FarmIcons";

export const sections = [
  ["Visão geral", Cattle],
  ["Dados cadastrais", FileText],
  ["Identificações", Tag],
  ["Pesagens", Weighing],
  ["Movimentações", MoveRight],
  ["Histórico", History],
] as const;
export const movementTab = sections.findIndex(
  ([label]) => label === "Movimentações",
);
