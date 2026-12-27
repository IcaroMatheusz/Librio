import { useState } from "react";

import type { PageSource } from "./pageSource";
import { PageThumb } from "./PageGrid";

/** Barra de páginas com miniatura: arrastar não troca a página até soltar. */
export function PageSlider({ source, page, reversed, onGo }: { source: PageSource; page: number; reversed: boolean; onGo: (page: number) => void }) {
  const [scrub, setScrub] = useState<number>();
  const [hover, setHover] = useState<number>();
  const shown = scrub ?? page;
  const preview = scrub ?? hover;
  const last = Math.max(1, source.count - 1);
  const ratio = (value: number) => (reversed ? 1 - value / last : value / last);

  function commit() {
    if (scrub !== undefined && scrub !== page) onGo(scrub);
    setScrub(undefined);
  }

  return (
    <div className="relative flex min-w-32 flex-1 items-center">
      {preview !== undefined && (
        <div
          aria-hidden="true"
          style={{ left: `clamp(56px, ${ratio(preview) * 100}%, calc(100% - 56px))` }}
          className="pointer-events-none absolute bottom-9 w-28 -translate-x-1/2 rounded-lg border border-line bg-raised p-1.5 text-center text-xs font-semibold tabular-nums shadow-lg shadow-black/25"
        >
          <PageThumb source={source} index={preview} className="mb-1" />
          {preview + 1}
        </div>
      )}
      <input
        type="range"
        min={0}
        max={source.count - 1}
        value={shown}
        dir={reversed ? "rtl" : "ltr"}
        aria-label="Página"
        aria-valuetext={`Página ${shown + 1} de ${source.count}`}
        onChange={(event) => setScrub(Number(event.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse") return;
          const { left, width } = event.currentTarget.getBoundingClientRect();
          const position = Math.max(0, Math.min(1, (event.clientX - left - 8) / (width - 16)));
          setHover(Math.round((reversed ? 1 - position : position) * (source.count - 1)));
        }}
        onPointerLeave={() => setHover(undefined)}
        className="h-7 w-full cursor-pointer accent-accent"
      />
    </div>
  );
}
