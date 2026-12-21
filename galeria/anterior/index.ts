import { BookOpen, LayoutDashboard, Settings } from "lucide-react";
import {
  Administration,
  AnimalHealth,
  Breeding,
  FieldBook,
  Finance,
  LandMap,
  Pasture,
  Reports,
  Storehouse,
} from "./FarmIcons";
import { Cattle } from "./Cattle";
import type { Modulo } from "../icones/modulos";
export const existentes = {
  visao: LayoutDashboard,
  rebanho: Cattle,
  reproducao: Breeding,
  sanidade: AnimalHealth,
  manejo: FieldBook,
  pastagens: Pasture,
  estoque: Storehouse,
  financeiro: Finance,
  relatorios: Reports,
  mapas: LandMap,
  administracao: Administration,
  configuracoes: Settings,
  caderno: BookOpen,
} satisfies Record<Modulo, unknown>;
