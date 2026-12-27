import { createContext, useContext } from "react";

export interface ToastMessage {
  text: string;
  tone?: "info" | "error";
  action?: { label: string; onSelect: () => void };
}

export const ToastContext = createContext<(message: ToastMessage) => void>(() => {});

export const useToast = () => useContext(ToastContext);

export const errorText = (error: unknown, fallback = "Algo não saiu como esperado. Tente novamente.") => {
  const message = error instanceof Error ? error.message : "";
  // O Electron prefixa erros vindos do processo principal.
  return message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, "") || fallback;
};
