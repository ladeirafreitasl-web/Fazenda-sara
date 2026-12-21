// Adaptadores exclusivos da galeria. O build da aplicação não os importa.
import { createContext, useContext, type ComponentType } from "react";
import type { LucideProps } from "lucide-react";
import { Cattle as Nelore } from "@/components/Cattle";
import * as atuais from "@/components/FarmIcons";
import { IconeRural, type Modulo } from "./icones";
import type { Familia } from "./modelos";

export const FamiliaPainel = createContext<Familia>("Atual");

function adaptar(id: Modulo, Atual: ComponentType<LucideProps>) {
  return function Icone({ size = 24, ...props }: LucideProps) {
    const familia = useContext(FamiliaPainel);
    if (familia === "Atual") return <Atual size={size} {...props} />;
    return <IconeRural modulo={id} proposta={familia} size={Number(size)} />;
  };
}

export const Cattle = adaptar("rebanho", Nelore);
export const RanchGate = adaptar("manejo", atuais.RanchGate);
export const FieldBook = adaptar("caderno", atuais.FieldBook);
export const Manejo = adaptar("manejo", atuais.FieldBook);
export const AnimalHealth = adaptar("sanidade", atuais.AnimalHealth);
export const Pasture = adaptar("pastagens", atuais.Pasture);
export const Feed = adaptar("estoque", atuais.Feed);
