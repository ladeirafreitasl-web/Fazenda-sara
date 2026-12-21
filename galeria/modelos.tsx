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
} from "@/components/FarmIcons";
import { Cattle } from "@/components/Cattle";
import { IconeRural, modulos, type Modulo, type Proposta } from "./icones";

export type Familia = "Atual" | Proposta;
export const familias = ["Atual", "A", "B"] as const;
export const nomes = { Atual: "Atual", A: "Gravura", B: "Geométrica" };
export const ids = Object.keys(modulos) as Modulo[];
const existentes = {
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

export const conceitos: Record<Modulo, string> = {
  visao:
    "Sede, sol e talhões vistos em conjunto, do horizonte ao primeiro plano.",
  rebanho: "Perfil do Nelore com cupim alto, barbela marcada e orelha curta.",
  reproducao:
    "A matriz abaixa a cabeça até o focinho do bezerro. O espaço entre os perfis separa as duas gerações.",
  sanidade: "Seringa e frasco de vacina para o cuidado sanitário do rebanho.",
  manejo:
    "Tronco de contenção visto em perspectiva, com pescoceira e tábuas laterais.",
  pastagens:
    "Folhas de capim forrageiro saem da mesma touceira em diferentes estágios de crescimento.",
  estoque: "Saco de suplemento com boca amarrada e três grãos no centro.",
  financeiro:
    "Os pratos de uma balança comparam custos e retorno. Um broto arremata o eixo.",
  relatorios:
    "Prancheta de campo com anotações e barras de desempenho produtivo.",
  mapas: "Limite da propriedade e divisões dos piquetes em vista aérea.",
  administracao:
    "Uma equipe de campo identificada pela aba do chapéu e pela gola da camisa.",
  configuracoes:
    "Trilhos de ajuste com cursores facetados inspirados nas ferragens do curral.",
  caderno: "Lombada com espiral, marcador de página e lápis de campo.",
};

export function Amostra({
  id,
  familia,
  size,
}: {
  id: Modulo;
  familia: Familia;
  size: number;
}) {
  const Atual = existentes[id];
  return familia === "Atual" ? (
    <Atual size={size} aria-hidden="true" />
  ) : (
    <IconeRural modulo={id} proposta={familia} size={size} />
  );
}
