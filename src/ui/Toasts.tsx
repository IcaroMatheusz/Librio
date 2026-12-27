import { useCallback, useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";

import { ToastContext, type ToastMessage } from "./toastContext";

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage & { id: number }>();
  const notify = useCallback((next: ToastMessage) => {
    setMessage((current) => ({ ...next, id: (current?.id ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(
      () => setMessage(undefined),
      message.tone === "error" || message.action ? 9000 : 4500,
    );
    return () => window.clearTimeout(timer);
  }, [message]);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4">
        {message && (
          <div
            key={message.id}
            role={message.tone === "error" ? "alert" : "status"}
            className="enter pointer-events-auto flex max-w-xl items-center gap-3 rounded-xl border border-line bg-raised py-2 pr-2 pl-4 text-sm text-ink shadow-lg shadow-black/25"
          >
            <span className={message.tone === "error" ? "text-danger" : undefined}>{message.text}</span>
            {message.action && (
              <button
                type="button"
                className="shrink-0 rounded-md px-2 py-1 font-semibold text-accent-text hover:bg-hover"
                onClick={() => {
                  message.action?.onSelect();
                  setMessage(undefined);
                }}
              >
                {message.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dispensar aviso"
              className="rounded-md p-1.5 text-mute hover:bg-hover hover:text-ink"
              onClick={() => setMessage(undefined)}
            >
              <X aria-hidden="true" size={15} />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
