import { useState } from "react";

/**
 * Barra de posição do livro com uma marca no começo de cada capítulo, como no
 * KOReader. Enquanto o ponteiro passa ou arrasta, mostra o nome do capítulo.
 */
export function ChapterSlider({
  word,
  total,
  starts,
  titles,
  reversed,
  valueText,
  chapterAt,
  onChange,
}: {
  word: number;
  total: number;
  starts: readonly number[];
  titles: readonly string[];
  reversed: boolean;
  valueText: string;
  chapterAt: (word: number) => number;
  onChange: (word: number) => void;
}) {
  const [hover, setHover] = useState<number>();
  const last = Math.max(1, total - 1);
  const ratio = (value: number) => (reversed ? 1 - value / last : value / last);
  // Capítulos vazios e o primeiro não ganham marca: começam no mesmo ponto.
  const marks = starts.filter((start, index) => index > 0 && start > 0 && start < total && start !== starts[index - 1]);
  const shown = hover === undefined ? undefined : titles[chapterAt(hover)];

  return (
    <div className="relative flex h-7 min-w-32 flex-1 items-center">
      {shown && (
        <div
          aria-hidden="true"
          style={{ left: `clamp(80px, ${ratio(hover!) * 100}%, calc(100% - 80px))` }}
          className="pointer-events-none absolute bottom-8 max-w-56 -translate-x-1/2 truncate rounded-lg border border-line bg-raised px-2.5 py-1.5 text-xs font-semibold shadow-lg shadow-black/25"
        >
          {shown}
        </div>
      )}
      {marks.map((start) => (
        <span
          key={start}
          aria-hidden="true"
          style={{ left: `calc(8px + ${ratio(start)} * (100% - 16px))` }}
          className="pointer-events-none absolute top-1 h-1.5 w-0.5 -translate-x-1/2 rounded-full bg-gold"
        />
      ))}
      <input
        type="range"
        min={0}
        max={last}
        value={word}
        dir={reversed ? "rtl" : "ltr"}
        aria-label="Posição no livro"
        aria-valuetext={valueText}
        onChange={(event) => {
          const value = Number(event.target.value);
          setHover(value);
          onChange(value);
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse") return;
          const { left, width } = event.currentTarget.getBoundingClientRect();
          const position = Math.max(0, Math.min(1, (event.clientX - left - 8) / (width - 16)));
          setHover(Math.round((reversed ? 1 - position : position) * last));
        }}
        onPointerLeave={() => setHover(undefined)}
        onBlur={() => setHover(undefined)}
        className="h-7 w-full cursor-pointer accent-accent"
      />
    </div>
  );
}
