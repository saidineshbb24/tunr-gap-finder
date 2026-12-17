import { useSyncExternalStore } from "react";

// Light or dark. The choice puts a "dark" class on <html> (index.css switches the colour tokens on it) and is saved per browser.
// One shared store, so the top-nav toggle and the antd theme in main.tsx always agree.
export type ThemeMode = "light" | "dark";

const KEY = "tgf.theme";
const listeners = new Set<() => void>();

function read(): ThemeMode {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light"; // storage blocked: start in light, never crash
  }
}

function apply(next: ThemeMode) {
  document.documentElement.classList.toggle("dark", next === "dark");
}

// Applied at import time, before the first render, so a saved dark theme does not flash light.
let mode: ThemeMode = read();
apply(mode);

function setMode(next: ThemeMode) {
  mode = next;
  apply(next);
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // storage blocked: the choice holds for this page view only
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useTheme() {
  const current = useSyncExternalStore(subscribe, () => mode);
  return { mode: current, toggle: () => setMode(current === "dark" ? "light" : "dark") };
}
