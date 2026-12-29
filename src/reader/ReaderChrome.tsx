import { useEffect, type ReactNode } from "react";
import { ArrowLeft, Maximize, Minimize } from "lucide-react";

import { IconButton } from "../ui/controls";
import type { ReaderChrome } from "./useReaderChrome";

interface BarsProps {
  chrome: ReaderChrome;
  title: string;
  subtitle?: string;
  onBack: () => void;
  isFullscreen: boolean;
  /** Há um painel à direita: os botões da janela ficam sobre ele, e não sobre esta barra. */
  docked?: boolean;
  onToggleFullscreen: () => void;
  tools: ReactNode;
  footer: ReactNode;
}

// Vidro: as barras deixam a página aparecer, borrada, por baixo delas.
const bar =
  "absolute inset-x-0 z-20 bg-desk/80 text-ink backdrop-blur-xl backdrop-saturate-150 transition-[opacity,transform] duration-200 ease-out";

export function ReaderBars({
  chrome,
  title,
  subtitle,
  onBack,
  isFullscreen,
  docked,
  onToggleFullscreen,
  tools,
  footer,
}: BarsProps) {
  const { visible, hold, show } = chrome;
  const hidden = !visible;
  const holding = {
    onPointerEnter: () => hold(true),
    onPointerLeave: () => hold(false),
    onFocus: show,
  };
  return (
    <>
      <header
        {...holding}
        className={`${bar} top-0 border-b border-line ${hidden ? "pointer-events-none -translate-y-2 opacity-0" : ""}`}
      >
        <div
          style={{ WebkitAppRegion: hidden ? "no-drag" : "drag" } as React.CSSProperties}
          className={`flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 pl-2 ${
            isFullscreen || docked ? "pr-2" : "pr-2 in-data-desktop:pr-[148px]"
          }`}
        >
          <div className="no-drag flex min-w-0 flex-1 basis-40 items-center gap-2">
            <IconButton label="Voltar ao acervo" hint="Esc" icon={ArrowLeft} onClick={onBack} />
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold">{title}</h1>
              {subtitle && <p className="truncate text-xs text-mute">{subtitle}</p>}
            </div>
          </div>
          <div className="no-drag flex flex-wrap items-center gap-1">
            {tools}
            <IconButton
              label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
              hint="F"
              icon={isFullscreen ? Minimize : Maximize}
              onClick={onToggleFullscreen}
            />
          </div>
        </div>
      </header>
      <footer
        {...holding}
        className={`${bar} bottom-0 border-t border-line px-4 py-2 ${hidden ? "pointer-events-none translate-y-2 opacity-0" : ""}`}
      >
        {footer}
      </footer>
    </>
  );
}

/** Painel de opções ligado a um botão da barra. */
export function ReaderPanel({
  label,
  chrome,
  onClose,
  children,
}: {
  label: string;
  chrome: ReaderChrome;
  onClose: () => void;
  children: ReactNode;
}) {
  const { hold } = chrome;
  useEffect(() => {
    hold(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      hold(false);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [hold, onClose]);
  return (
    <>
      <div className="absolute inset-0 z-20" onPointerDown={onClose} />
      <section
        data-reader-layer
        aria-label={label}
        className="enter absolute top-14 right-3 z-30 max-h-[calc(100dvh-9rem)] w-[min(22rem,calc(100vw-1.5rem))] space-y-4 overflow-y-auto rounded-xl border border-line bg-raised/90 p-4 text-ink shadow-lg shadow-black/25 backdrop-blur-xl backdrop-saturate-150"
      >
        {children}
      </section>
    </>
  );
}

/** Uma seção do painel, com o título em versalete e as opções juntas embaixo. */
export function PanelSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="space-y-3 border-t border-line pt-3.5 first:border-t-0 first:pt-0">
      <h2 className="text-[11px] font-bold tracking-[0.08em] text-mute uppercase">{label}</h2>
      {children}
    </section>
  );
}

export function PanelGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-1.5 text-[13px] font-semibold text-soft">{label}</h2>
      {children}
    </div>
  );
}
