import { Download } from "lucide-react";
import { useLocation } from "react-router-dom";

import librioIcon from "../assets/librio-icon.png";
import { useDesktopUpdates } from "../contexts/DesktopUpdateContext";

/** Faixa de arraste da janela. No leitor, a própria barra de leitura faz esse papel. */
export function DesktopTitleBar() {
  const { status, checkForUpdates } = useDesktopUpdates();
  const { pathname } = useLocation();
  if (!window.librioDesktop || pathname.startsWith("/read/")) return null;
  const ready = status.status === "downloaded";
  return (
    <header
      style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
      className="flex h-[38px] items-center gap-2 bg-desk pr-[148px] pl-3.5 text-[13px] font-bold tracking-tight select-none"
    >
      <img src={librioIcon} alt="" className="size-5 rounded" />
      Librio
      {(ready || status.status === "downloading") && (
        <button
          type="button"
          onClick={() => void checkForUpdates()}
          className="no-drag ml-auto inline-flex h-6.5 items-center gap-1.5 rounded-md bg-tint px-2.5 text-xs font-semibold text-accent-text hover:brightness-110"
        >
          <Download aria-hidden="true" size={13} />
          {ready ? "Atualização pronta" : `Baixando atualização ${status.percent ?? 0}%`}
        </button>
      )}
    </header>
  );
}
