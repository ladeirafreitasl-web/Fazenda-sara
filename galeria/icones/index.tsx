import type { ReactElement, SVGProps } from "react";
import { gravura } from "./gravura";
import { geometrica } from "./geometrica";

export const modulos = {
  visao: "Visão geral",
  rebanho: "Rebanho",
  reproducao: "Reprodução",
  sanidade: "Sanidade",
  manejo: "Manejo",
  pastagens: "Pastagens",
  estoque: "Estoque",
  financeiro: "Financeiro",
  relatorios: "Relatórios",
  mapas: "Mapas",
  administracao: "Administração",
  configuracoes: "Configurações",
  caderno: "Caderno de campo",
} as const;

export type Modulo = keyof typeof modulos;
export type Proposta = "A" | "B";
export type Desenhos = Record<Modulo, (detalhe: boolean) => ReactElement>;
type Props = Omit<SVGProps<SVGSVGElement>, "children" | "size"> & {
  modulo: Modulo;
  proposta: Proposta;
  size?: number;
};

export function IconeRural({ modulo, proposta, size = 24, ...props }: Props) {
  const linha = proposta === "A";
  const draw = linha ? gravura[modulo] : geometrica[modulo];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      {...props}
      data-modulo={modulo}
      data-proposta={proposta}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      stroke={linha ? "currentColor" : "none"}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={size < 24 ? 2.45 : 2.15}
      fill={linha ? "none" : "currentColor"}
      fillRule="evenodd"
    >
      {draw(size >= 28)}
    </svg>
  );
}
