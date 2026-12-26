import { ArrowUpRight, Bell, ChevronRight, X } from "lucide-react";
import type { LucideProps } from "lucide-react";
import type { ComponentType } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AppearanceSettings } from "./AppearanceSettings";
import {
  tamanhoMenu,
  Administration,
  AnimalHealth,
  Breeding,
  FieldBook,
  RanchGate,
  OverviewIcon,
  Finance,
  LandMap,
  Pasture,
  Reports,
  Storehouse,
} from "./FarmIcons";
import { Brand, COMPANY_NAME, Relief } from "./Identity";
import type { Area } from "@/features/field/shell";
import { Cattle } from "./Cattle";

export interface Module {
  name: string;
  icon: ComponentType<LucideProps>;
  features: string;
}

const sections = [
  {
    title: "Pecuária",
    items: [
      { name: "Rebanho", icon: Cattle, features: "Animais · Lotes" },
      { name: "Reprodução", icon: Breeding, features: "Reprodução · Genética" },
      { name: "Sanidade", icon: AnimalHealth, features: "Sanidade" },
      { name: "Manejo", icon: RanchGate, features: "Manejo · Pesagens" },
      {
        name: "Pastagens",
        icon: Pasture,
        features: "Pastagens · Nutrição · Produção",
      },
    ],
  },
  {
    title: "Gestão",
    items: [
      {
        name: "Estoque",
        icon: Storehouse,
        features: "Estoque · Compras · Vendas",
      },
      {
        name: "Financeiro",
        icon: Finance,
        features: "Financeiro · Patrimônio",
      },
      {
        name: "Relatórios",
        icon: Reports,
        features: "Relatórios · Documentos",
      },
      { name: "Mapas", icon: LandMap, features: "Mapas" },
    ],
  },
] satisfies { title: string; items: Module[] }[];

const administration: Module = {
  name: "Administração",
  icon: Administration,
  features: "Funcionários · Permissões",
};
export const notifications: Module = {
  name: "Notificações",
  icon: Bell,
  features: "Notificações",
};

interface NavigationProps {
  onOpen: (item: Module) => void;
  onHome?: () => void;
  collapsed?: boolean;
  active?: Area;
  onField?: () => void;
  mobile?: boolean;
}

export function Navigation({
  onOpen,
  onHome,
  collapsed,
  active = "Visão geral",
  onField,
  mobile,
}: NavigationProps) {
  function moduleButton(item: Module) {
    return (
      <button
        key={item.name}
        type="button"
        title={collapsed ? item.name : undefined}
        aria-label={item.name}
        className="nav-link"
        aria-haspopup={item.name === "Rebanho" ? undefined : "dialog"}
        aria-current={item.name === active ? "page" : undefined}
        onClick={() => onOpen(item)}
      >
        <item.icon size={tamanhoMenu} aria-hidden="true" />
        {!collapsed && (
          <>
            {item.name}
            <ChevronRight size={15} className="nav-arrow" />
          </>
        )}
      </button>
    );
  }

  return (
    <>
      <div className="brand-row">
        <a
          href="#painel"
          onClick={(e) => {
            if (onHome) {
              e.preventDefault();
              onHome();
            }
          }}
          aria-label={COMPANY_NAME}
          title={collapsed ? COMPANY_NAME : undefined}
          className="brand-link"
        >
          <Brand compact={collapsed} />
        </a>
        {mobile && (
          <Dialog.Close aria-label="Fechar menu" className="icon-button">
            <X size={22} />
          </Dialog.Close>
        )}
      </div>
      <nav aria-label="Principal" className="navigation">
        <a
          href="#painel"
          aria-current={active === "Visão geral" ? "page" : undefined}
          aria-label="Visão geral"
          title={collapsed ? "Visão geral" : undefined}
          onClick={(e) => {
            if (onHome) {
              e.preventDefault();
              onHome();
            }
          }}
          className="nav-link"
        >
          <OverviewIcon size={tamanhoMenu} aria-hidden="true" />
          {!collapsed && (
            <>
              Visão geral <ChevronRight className="active-arrow" size={16} />
            </>
          )}
        </a>
        {sections.map((section) => (
          <div key={section.title} role="group" aria-label={section.title}>
            {collapsed ? (
              <div className="nav-divider" />
            ) : (
              <p className="nav-heading">{section.title}</p>
            )}
            {section.items.map(moduleButton)}
          </div>
        ))}
        <div className="nav-divider" />
        {moduleButton(administration)}
        <AppearanceSettings navigation compact={collapsed} />
      </nav>
      <a
        className="field-shortcut"
        href="/campo"
        aria-current={active === "Caderno de campo" ? "page" : undefined}
        onClick={(e) => {
          if (onField && !e.metaKey && !e.ctrlKey) {
            e.preventDefault();
            onField();
          }
        }}
        aria-label="Caderno de campo"
        title={collapsed ? "Caderno de campo" : undefined}
      >
        <Relief />
        <FieldBook size={tamanhoMenu} />
        {!collapsed && (
          <>
            <span>Caderno de campo</span>
            <ArrowUpRight size={18} />
          </>
        )}
      </a>
    </>
  );
}
