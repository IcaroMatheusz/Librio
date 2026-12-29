import { useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";

import { IconButton } from "../ui/controls";
import { clampDock, DOCK_KEY } from "./dockWidth";

/** Mapas ao lado do livro, que continua sendo lido no espaço que sobra. */
export function MapDock({ width, onWidth, onExpand, onClose, children }: {
  width: number;
  /** Chega ao soltar a borda: o livro só se rearruma uma vez. */
  onWidth: (width: number) => void;
  onExpand: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [dragged, setDragged] = useState<number>();
  const commit = (next: number) => {
    const value = clampDock(next);
    localStorage.setItem(DOCK_KEY, String(value));
    setDragged(undefined);
    onWidth(value);
  };
  return createPortal(
    <aside
      data-reader-layer
      aria-label="Mapas salvos"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.preventDefault();
        onClose();
      }}
      style={{ width: dragged ?? width }}
      className="fixed inset-y-0 right-0 z-40 flex flex-col border-l border-line bg-surface text-ink"
    >
      {/* Faixa dos botões da janela: nada fica embaixo deles. */}
      <div aria-hidden="true" style={{ WebkitAppRegion: "drag" } as CSSProperties} className="h-(--window-controls) shrink-0 bg-canvas" />
      <header className="flex items-center gap-1 border-b border-line py-1.5 pr-2 pl-4">
        <h2 className="min-w-0 flex-1 truncate text-sm font-bold">Mapas salvos</h2>
        <IconButton label="Abrir em tamanho grande" icon={Maximize2} onClick={onExpand} />
        <IconButton label="Fechar mapas" icon={X} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Largura dos mapas"
        aria-valuenow={dragged ?? width}
        aria-valuemin={300}
        aria-valuemax={clampDock(Number.POSITIVE_INFINITY)}
        tabIndex={0}
        onKeyDown={(event) => {
          const step = { ArrowLeft: 40, ArrowRight: -40 }[event.key];
          if (!step) return;
          event.preventDefault();
          commit(width + step);
        }}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragged(width);
        }}
        onPointerMove={(event) => dragged !== undefined && setDragged(clampDock(window.innerWidth - event.clientX))}
        onPointerUp={() => dragged !== undefined && commit(dragged)}
        onPointerCancel={() => setDragged(undefined)}
        className="absolute inset-y-0 -left-1 w-2 cursor-col-resize touch-none hover:bg-accent/50 focus-visible:bg-accent/50"
      />
    </aside>,
    document.body,
  );
}
