import { useSyncExternalStore } from "react";

export type Appearance = "light" | "dark" | "system";

// Preferência de apresentação do navegador, independente do cofre e da sessão.
const key = "vda.appearance";
const device = window.matchMedia?.("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

function read(): Appearance {
  try {
    const stored = localStorage.getItem(key);
    if (stored === "dark" || stored === "system") return stored;
  } catch {
    // O dispositivo pode bloquear o armazenamento local.
  }
  return "light";
}

function resolve(preference: Appearance) {
  return preference === "system"
    ? device?.matches
      ? "dark"
      : "light"
    : preference;
}

let state = { preference: read(), saved: true };

function apply(preference: Appearance, saved: boolean) {
  document.documentElement.dataset.theme = resolve(preference);
  state = { preference, saved };
  listeners.forEach((notify) => notify());
}

export function setAppearance(preference: Appearance) {
  try {
    localStorage.setItem(key, preference);
  } catch {
    apply(preference, false);
    return;
  }
  apply(preference, true);
}

function syncTabs(event: StorageEvent) {
  if (event.key === key || event.key === null) apply(read(), true);
}

function syncDevice() {
  if (state.preference === "system") apply(state.preference, state.saved);
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    device?.addEventListener("change", syncDevice);
    window.addEventListener("storage", syncTabs);
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      device?.removeEventListener("change", syncDevice);
      window.removeEventListener("storage", syncTabs);
    }
  };
}

// Aplicar antes de renderizar o painel ou a tela de abertura do caderno.
apply(state.preference, true);

export function useAppearance() {
  return useSyncExternalStore(subscribe, () => state);
}
