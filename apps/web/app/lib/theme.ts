import { useSyncExternalStore } from "react";

/** "system" follows the device's light/dark setting; it is the default. */
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];
export const THEME_STORAGE_KEY = "dtp-theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Runs in <head> before the page paints, so a dark-mode visitor never sees a white
 * flash. Keep it in step with applyTheme() below.
 */
export const themeInitScript = `(function(){try{var c=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=c==="dark"||(c!=="light"&&matchMedia(${JSON.stringify(
  DARK_QUERY,
)}).matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

function isChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.includes(value as ThemeChoice);
}

export function readThemeChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isChoice(stored) ? stored : "system";
  } catch {
    return "system"; // storage blocked (private mode, strict settings)
  }
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): "light" | "dark" {
  return choice === "system" ? (systemDark ? "dark" : "light") : choice;
}

export function applyTheme(choice: ThemeChoice) {
  const dark = resolveTheme(choice, window.matchMedia(DARK_QUERY).matches) === "dark";
  document.documentElement.classList.toggle("dark", dark);
}

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Not saved, but still applied for this page view.
  }
  applyTheme(choice);
  notify();
}

let systemQuery: MediaQueryList | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    systemQuery = window.matchMedia(DARK_QUERY);
    systemQuery.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      systemQuery?.removeEventListener("change", onSystemChange);
      systemQuery = null;
      window.removeEventListener("storage", onStorage);
    }
  };
}

// The device switched light/dark: follow it while the choice is "system".
function onSystemChange() {
  applyTheme(readThemeChoice());
  notify();
}

// Another tab changed the theme.
function onStorage(e: StorageEvent) {
  if (e.key === THEME_STORAGE_KEY || e.key === null) onSystemChange();
}

/** The visitor's theme choice and a setter. Renders as "system" on the server. */
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribe, readThemeChoice, () => "system" as const);
  return [choice, setThemeChoice];
}
