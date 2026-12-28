import type { ReactNode } from "react";
import { Undo2, X } from "lucide-react";

/**
 * Depois de um salto pela barra, pela grade ou pelo sumário, guarda o lugar de
 * onde a leitura saiu, como o Page Flip do Kindle.
 */
export function ReturnSpot({ label, preview, onReturn, onDismiss }: { label: string; preview?: ReactNode; onReturn: () => void; onDismiss: () => void }) {
  return (
    <div className="enter absolute right-4 bottom-20 z-20 flex items-stretch overflow-hidden rounded-xl border border-accent/60 bg-raised text-ink shadow-lg shadow-black/30">
      <button type="button" onClick={onReturn} className="flex items-center gap-2.5 py-2 pr-3 pl-2 text-left text-sm font-semibold hover:bg-hover">
        {preview ? <span className="w-11 shrink-0">{preview}</span> : <Undo2 aria-hidden="true" size={18} className="ml-1 text-accent-text" />}
        {label}
      </button>
      <button type="button" aria-label="Esquecer o lugar anterior" onClick={onDismiss} className="border-l border-line px-2 text-mute hover:bg-hover hover:text-ink">
        <X aria-hidden="true" size={16} />
      </button>
    </div>
  );
}
