import type { PanelTotals } from "./features/field/herd";
import { AppearanceSettings } from "@/components/AppearanceSettings";
import { Suspense, useState, useEffect, type ComponentType } from "react";
import { Relief } from "@/components/Identity";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  Bell,
  CloudOff,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import {
  Navigation,
  notifications,
  type Module,
} from "@/components/Navigation";
import { Dashboard } from "@/features/dashboard/Dashboard";

import type { Area, FieldProps } from "./features/field/shell";

const hashes: Record<Area, string> = {
  "Visão geral": "#painel",
  Rebanho: "#rebanho",
  "Caderno de campo": "#campo",
};
const fromLocation = (): Area =>
  location.hash === "#rebanho"
    ? "Rebanho"
    : location.hash === "#campo"
      ? "Caderno de campo"
      : "Visão geral";
export function App({
  Field,
  preview = false,
}: {
  Field: ComponentType<FieldProps>;
  preview?: boolean;
}) {
  const [confirmed, setConfirmed] = useState<PanelTotals>();
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [selected, select] = useState<Module>();
  const [area, setArea] = useState<Area>(fromLocation);
  const [visited, setVisited] = useState(area !== "Visão geral" || preview);
  const [controls, setControls] = useState<HTMLElement | null>(null);
  const home = area === "Visão geral";
  function activate(next: Area) {
    setMenu(false);
    select(undefined);
    setArea(next);
    if (next !== "Visão geral") setVisited(true);
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  }
  function navigate(next: Area) {
    if (location.hash !== hashes[next])
      history.pushState(null, "", hashes[next]);
    activate(next);
  }
  useEffect(() => {
    const back = () => activate(fromLocation());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  const navigation = {
    active: area,
    onHome: () => navigate("Visão geral"),
    onField: () => navigate("Caderno de campo"),
  };
  function open(item: Module) {
    setMenu(false);
    if (item.name === "Rebanho") navigate("Rebanho");
    else select(item);
  }
  const fieldLink =
    selected && ["Manejo", "Administração"].includes(selected.name);
  const PanelIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="layout" data-collapsed={collapsed}>
      <aside id="sidebar" className="sidebar sidebar-desktop">
        <Navigation {...navigation} collapsed={collapsed} onOpen={open} />
      </aside>
      <div id="painel">
        <header className="app-header">
          <div className="header-inner">
            <Dialog.Root open={menu} onOpenChange={setMenu}>
              <Dialog.Trigger
                aria-label="Abrir menu"
                className="icon-button lg:hidden"
              >
                <Menu size={23} />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="scrim" />
                <Dialog.Content
                  aria-describedby={undefined}
                  className="sidebar sidebar-mobile"
                >
                  <Dialog.Title className="sr-only">Menu</Dialog.Title>
                  <Navigation {...navigation} mobile onOpen={open} />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <button
              className="icon-button max-lg:hidden"
              aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
              aria-expanded={!collapsed}
              aria-controls="sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelIcon size={20} />
            </button>
            <span className="header-divider max-sm:hidden" />
            <div className="page-name max-sm:sr-only">{area}</div>
            {(home && !confirmed) || preview ? (
              <span className="demo-badge">
                <span className="demo-dot" />
                <span>{home ? "Dados de demonstração" : "Demonstração"}</span>
              </span>
            ) : (
              <span className="grow" />
            )}
            <div ref={setControls} className="field-controls" />
            {home && !preview && (
              <button
                type="button"
                className="icon-button access-sync"
                aria-label="Entrar para sincronizar"
                title="Entrar para sincronizar"
                onClick={() => navigate("Rebanho")}
              >
                <CloudOff size={20} />
              </button>
            )}
            <span className="header-divider" />
            <AppearanceSettings />
            <button
              className="icon-button"
              aria-label="Notificações"
              aria-haspopup="dialog"
              onClick={() => open(notifications)}
            >
              <Bell size={21} />
            </button>
          </div>
        </header>
        <main hidden={!home}>
          <Dashboard
            key={confirmed ? "operacional" : "demo"}
            confirmed={confirmed}
          />
        </main>
        {visited && (
          <div hidden={home}>
            <Suspense
              fallback={
                <p role="status" className="loading-field">
                  Abrindo {area}…
                </p>
              }
            >
              <Field
                shell={{
                  area,
                  controls,
                  navigate,
                  preview,
                  onConfirmed: setConfirmed,
                }}
              />
            </Suspense>
          </div>
        )}
      </div>
      <Dialog.Root
        open={!!selected}
        onOpenChange={(isOpen) => {
          if (!isOpen) select(undefined);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="scrim" />
          <Dialog.Content className="module-dialog">
            <div className="module-masthead">
              <Relief />
              {selected && <selected.icon size={28} aria-hidden="true" />}
              <Dialog.Title>{selected?.name}</Dialog.Title>
            </div>
            <Dialog.Description className="module-copy">
              {fieldLink
                ? "Use os atalhos do caderno de campo para consultar os registros autorizados da propriedade."
                : "Módulo em planejamento. Recursos previstos para uma próxima etapa."}
            </Dialog.Description>
            <p className="module-features">{selected?.features}</p>
            {fieldLink && (
              <a
                className="module-action"
                href="/campo"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("Caderno de campo");
                }}
              >
                Abrir caderno de campo <ArrowUpRight size={18} />
              </a>
            )}
            <Dialog.Close
              aria-label="Fechar"
              className="icon-button absolute right-3 top-3"
            >
              <X size={20} />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
