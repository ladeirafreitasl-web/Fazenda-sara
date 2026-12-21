import type { SVGProps } from "react";
import { gravuras } from "./gravuras";

type Props = Omit<SVGProps<SVGSVGElement>, "children" | "size"> & {
  size?: number | string;
};
export type Motivo = keyof typeof gravuras;
export const MENU_ICON_SIZE = 27;

// Grade única de 40 unidades. As hachuras entram apenas quando há espaço
// entre os traços. O ícone herda a cor do texto de cada controle.
export function FarmIcon({
  motivo,
  size = 20,
  ...props
}: Props & { motivo: Motivo }) {
  const px = Number(size);
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      {...props}
      data-gravura={motivo}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={px < 18 ? 2.85 : px < 24 ? 2.5 : px < 28 ? 2.25 : 2.05}
    >
      {gravuras[motivo](px >= 28)}
    </svg>
  );
}

function icone(motivo: Motivo) {
  return function Gravura(props: Props) {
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
