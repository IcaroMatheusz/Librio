import { useCallback, useSyncExternalStore } from "react";

export type AppTheme = "dark" | "light";

const KEY = "librio:library-theme";
const listeners = new Set<() => void>();

function stored(): AppTheme {
  try {
    return window.localStorage.getItem(KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

let current: AppTheme = stored();

export const windowColors: Record<AppTheme, { color: string; symbolColor: string }> = {
  dark: { color: "#151827", symbolColor: "#CAD5E2" },
  light: { color: "#F2EADC", symbolColor: "#44403B" },
};

export function paintWindow(colors: { color: string; symbolColor: string }) {
  void window.librioDesktop?.setWindowColors?.(colors).catch(() => {});
}

export function applyTheme(theme: AppTheme = current) {
  document.documentElement.dataset.librio = theme;
  document.documentElement.style.colorScheme = theme;
  paintWindow(windowColors[theme]);
}

export function useAppTheme() {
  const theme = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
  const setTheme = useCallback((next: AppTheme) => {
    current = next;
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // A escolha continua valendo até fechar o app.
    }
    applyTheme(next);
    listeners.forEach((listener) => listener());
  }, []);
  return { theme, setTheme };
}
