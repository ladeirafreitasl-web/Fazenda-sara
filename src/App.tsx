import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Bell, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import {
  Navigation,
  notifications,
  type Module,
} from "@/components/Navigation";
import { Dashboard } from "@/features/dashboard/Dashboard";

export function App() {
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [selected, select] = useState<Module>();
  function open(item: Module) {
    setMenu(false);
    select(item);
  }
  const fieldLink =
    selected && ["Rebanho", "Manejo", "Administração"].includes(selected.name);
  const PanelIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="layout" data-collapsed={collapsed}>
      <aside id="sidebar" className="sidebar sidebar-desktop">
        <Navigation collapsed={collapsed} onOpen={open} />
      </aside>
      <main id="painel">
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
                  <Navigation onHome={() => setMenu(false)} onOpen={open} />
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
            <img
              className="header-mark lg:hidden"
              src="/marca-escura.svg"
              alt="Vale das Araras"
              width="42"
              height="42"
            />
            <span className="header-divider max-sm:hidden" />
            <h1 className="text-[17px] tracking-tight font-semibold max-sm:sr-only">
              Visão geral
            </h1>
            <span className="demo-badge">
              <span className="size-2 rounded-full bg-accent" />
              Dados de demonstração
            </span>
            <span className="header-divider" />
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
        <Dashboard />
      </main>
      <Dialog.Root
        open={!!selected}
        onOpenChange={(isOpen) => {
          if (!isOpen) select(undefined);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="scrim" />
          <Dialog.Content className="module-dialog">
            {selected && (
              <span className="bg-muted text-primary inline-flex p-3 rounded-full mb-4">
                <selected.icon size={24} aria-hidden="true" />
              </span>
            )}
            <Dialog.Title className="font-serif font-semibold text-2xl tracking-tight">
              {selected?.name}
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-muted-foreground">
              {fieldLink
                ? "Entre no caderno de campo para consultar os registros da propriedade. Os dados de demonstração ficam neste painel."
                : "Módulo em planejamento. Recursos previstos para uma próxima etapa."}
            </Dialog.Description>
            <p className="mt-5 border-t pt-4 text-sm font-medium text-foreground">
              {selected?.features}
            </p>
            {fieldLink && (
              <a
                className="mt-4 inline-flex rounded-control bg-primary px-4 py-3 font-semibold text-card hover:bg-primary-hover"
                href="/campo"
              >
                Abrir caderno de campo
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
