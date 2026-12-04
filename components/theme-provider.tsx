"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark" | "system";

type ThemeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const listeners = new Set<() => void>();
let currentMode: ThemeMode = "system";

function readMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem("app-theme-mode");
    if (stored === "light" || stored === "dark" || stored === "system") {
      currentMode = stored;
      return stored;
    }
  } catch {
    // Fall back to the browser's system theme when storage is blocked.
  }
  return currentMode;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

function applyTheme(mode: ThemeMode) {
  if (mode === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.dataset.theme = mode;
  }
}

export function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const mode = useSyncExternalStore(subscribe, readMode, (): ThemeMode => "system");

  useEffect(() => {
    applyTheme(mode);
  }, [mode]);

  const setMode = useCallback((nextMode: ThemeMode) => {
    currentMode = nextMode;
    applyTheme(nextMode);
    try {
      window.localStorage.setItem("app-theme-mode", nextMode);
    } catch {
      // Theme selection still applies for the current page when storage is blocked.
    }
    notifyListeners();
  }, []);

  return <ThemeContext.Provider value={{ mode, setMode }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
