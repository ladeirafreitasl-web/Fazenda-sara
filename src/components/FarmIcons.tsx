import {
  createContext,
  useContext,
  type SVGProps,
  type ReactNode,
} from "react";
import { silhuetas } from "./silhuetas";

type Props = Omit<SVGProps<SVGSVGElement>, "children" | "size"> & {
  size?: number | string;
};
export type Motivo = keyof typeof silhuetas;

// A prévia pode testar desenhos em toda a árvore, inclusive nos portais do menu.
// Sem um provedor, a aplicação continua usando os desenhos da biblioteca.
export const Amostras = createContext<
  Partial<Record<Motivo, { codigo: string; arte: (px: number) => ReactNode }>>
>({});
export const tamanhoMenu = 28;

// A comparação da prévia pode injetar o desenho anterior em qualquer tamanho.
export function FarmIcon({
  motivo,
  size = 20,
  ...props
}: Props & { motivo: Motivo }) {
  const px = Number(size);
  const amostra = useContext(Amostras)[motivo];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      {...props}
      data-motivo={motivo}
      data-amostra={amostra?.codigo}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="currentColor"
      fillRule="evenodd"
      stroke="none"
    >
      {amostra ? amostra.arte(px) : silhuetas[motivo]}
    </svg>
  );
}

function icone(motivo: Motivo) {
  return function IconeRural(props: Props) {
    return <FarmIcon {...props} motivo={motivo} />;
  };
}
export const OverviewIcon = icone("visao");
export const Cattle = icone("rebanho");
export const Breeding = icone("reproducao");
export const AnimalHealth = icone("sanidade");
export const RanchGate = icone("manejo");
export const Pasture = icone("pastagens");
export const Storehouse = icone("estoque");
export const Finance = icone("financeiro");
export const Reports = icone("relatorios");
export const LandMap = icone("mapas");
export const Administration = icone("administracao");
export const Adjustments = icone("configuracoes");
export const FieldBook = icone("caderno");
export const Weighing = icone("pesagem");
export const Feed = icone("nutricao");
