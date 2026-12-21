import { useId } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, MonitorSmartphone, Moon, Sun, X } from "lucide-react";
import { Adjustments, MENU_ICON_SIZE } from "./FarmIcons";
import { setAppearance, useAppearance } from "@/lib/appearance";

const choices = [
  {
    id: "light",
    name: "Tema claro",
    icon: Sun,
    detail: "Off-white e verde-musgo",
  },
  { id: "dark", name: "Tema escuro", icon: Moon, detail: "Carvão e grafite" },
  {
    id: "system",
    name: "Automático",
    icon: MonitorSmartphone,
    detail: "Seguir a preferência do dispositivo",
  },
] as const;

export function AppearanceSettings({
  navigation = false,
  compact = false,
}: {
  navigation?: boolean;
  compact?: boolean;
}) {
  const { preference, saved } = useAppearance();
  const group = useId();
  const Icon = navigation
    ? Adjustments
    : choices.find((c) => c.id === preference)!.icon;
  const title = navigation ? "Configurações" : "Configurações de aparência";
  return (
    <Dialog.Root>
      <Dialog.Trigger
        className={navigation ? "nav-link" : "icon-button appearance-trigger"}
        aria-label={title}
        title={title}
      >
        <Icon size={navigation ? MENU_ICON_SIZE : 21} />
        {!compact && <span>{navigation ? title : "Aparência"}</span>}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim settings-scrim" />
        <Dialog.Content className="module-dialog appearance-dialog">
          <Dialog.Title>Configurações</Dialog.Title>
          <Dialog.Close
            className="icon-button"
            aria-label="Fechar configurações"
          >
            <X size={20} />
          </Dialog.Close>
          <fieldset>
            <legend>Aparência</legend>
            {choices.map(({ id, name, icon: Preview, detail }) => (
              <label key={id} data-choice={id}>
                <input
                  type="radio"
                  name={group}
                  value={id}
                  aria-label={name}
                  checked={preference === id}
                  onChange={() => setAppearance(id)}
                />
                <span className="theme-sample">
                  <Preview size={22} />
                </span>
                <span>
                  <strong>{name}</strong>
                  <small>{detail}</small>
                </span>
                <span className="theme-check">
                  <Check size={15} />
                </span>
              </label>
            ))}
          </fieldset>
          <Dialog.Description role="status">
            {saved
              ? "A escolha fica salva neste navegador, inclusive sem conexão."
              : "Armazenamento indisponível. A escolha vale só para esta sessão."}
          </Dialog.Description>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
