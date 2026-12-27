import { useEffect, useRef, useState } from "react";
import { ChevronsLeft, ChevronsRight, Pause, Play, X } from "lucide-react";
import { normalizeRsvp, rsvpFonts, rsvpSpeed, type RsvpSettings } from "@shared/rsvpSettings";

import { Button, IconButton, Segmented } from "../ui/controls";

const KEY = "librio:rsvp-settings";

function loadSettings(): RsvpSettings {
  try {
    return normalizeRsvp(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return normalizeRsvp();
  }
}

/** Letra em que o olho se fixa melhor, um pouco antes do centro da palavra. */
function splitWord(word: string): [string, string, string] {
  const letters = Array.from(word);
  const anchor = Math.min(letters.length - 1, [0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3][letters.length] ?? 4);
  return [letters.slice(0, anchor).join(""), letters[anchor] ?? "", letters.slice(anchor + 1).join("")];
}

function wordDelay(word: string, wpm: number): number {
  const pause = /[.!?…]["”’)]?$/.test(word) ? 2.1 : /[,;:—–]$/.test(word) ? 1.5 : 1;
  return (60_000 / wpm) * pause * (word.length > 11 ? 1.35 : 1);
}

export function RsvpOverlay({
  words,
  start,
  autoPlay,
  chapterTitle,
  onWord,
  onChapterEnd,
  onClose,
}: {
  words: string[];
  start: number;
  /** Continua tocando ao passar de um capítulo para outro. */
  autoPlay: boolean;
  chapterTitle: string;
  onWord: (word: number) => void;
  /** Retorna falso quando este é o último capítulo. */
  onChapterEnd: () => boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [playing, setPlaying] = useState(autoPlay);
  const [settings, setSettings] = useState(loadSettings);
  const { wpm, font } = settings;
  const word = words[index] ?? "";
  const [prefix, anchor, suffix] = splitWord(word);
  const report = useRef(onWord);
  const chapterEnd = useRef(onChapterEnd);
  useEffect(() => {
    report.current = onWord;
    chapterEnd.current = onChapterEnd;
  });

  useEffect(() => report.current(index), [index]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (index + 1 < words.length) setIndex(index + 1);
      else if (!chapterEnd.current()) setPlaying(false);
    }, wordDelay(word, wpm));
    return () => window.clearTimeout(timer);
  }, [index, playing, word, words, wpm]);

  function change(next: Partial<RsvpSettings>) {
    const value = normalizeRsvp({ ...settings, ...next });
    setSettings(value);
    localStorage.setItem(KEY, JSON.stringify(value));
  }
  const jump = (delta: number) => setIndex((value) => Math.max(0, Math.min(words.length - 1, value + delta)));

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const actions: Record<string, () => void> = {
        " ": () => setPlaying((value) => !value),
        ArrowLeft: () => jump(-10),
        ArrowRight: () => jump(10),
        ArrowUp: () => change({ wpm: wpm + 25 }),
        ArrowDown: () => change({ wpm: wpm - 25 }),
        Escape: onClose,
      };
      const action = actions[event.key];
      event.stopImmediatePropagation();
      if (!action) return;
      if (event.key === " " && event.target instanceof HTMLElement && event.target.closest("button")) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });

  return (
    <section data-reader-layer aria-label="Leitura rápida" className="absolute inset-0 z-40 flex flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between gap-4 py-2 pr-3 pl-5 in-data-desktop:pr-[148px]">
        <div className="min-w-0">
          <h2 className="text-sm font-bold">Leitura rápida</h2>
          <p className="truncate text-xs text-mute">{chapterTitle}</p>
        </div>
        <Button variant="quiet" icon={X} onClick={onClose}>
          Voltar ao texto
        </Button>
      </header>
      <button
        type="button"
        aria-label={playing ? "Pausar" : "Começar"}
        onClick={() => setPlaying(!playing)}
        className="flex min-h-0 flex-1 flex-col items-center justify-center gap-10 px-6"
      >
        <span
          className="grid w-full max-w-4xl grid-cols-[1fr_auto_1fr] border-y border-line py-8 text-[clamp(2rem,5.5vw,4.25rem)] leading-tight font-bold"
          style={{ fontFamily: rsvpFonts[font].family }}
        >
          <span className="overflow-hidden text-right whitespace-pre">{prefix}</span>
          <span className="text-accent-text">{anchor}</span>
          <span className="overflow-hidden text-left whitespace-pre">{suffix}</span>
        </span>
        <span className={`max-w-2xl text-center text-base leading-relaxed text-mute transition-opacity ${playing ? "opacity-0" : ""}`}>
          {words.slice(Math.max(0, index - 12), index).join(" ")} <strong className="text-ink">{word}</strong>{" "}
          {words.slice(index + 1, index + 14).join(" ")}
        </span>
      </button>
      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 border-t border-line px-5 py-3">
        <div className="flex items-center gap-1">
          <IconButton label="Voltar 10 palavras" hint="←" icon={ChevronsLeft} onClick={() => jump(-10)} />
          <Button variant="primary" icon={playing ? Pause : Play} onClick={() => setPlaying(!playing)}>
            {playing ? "Pausar" : "Começar"}
          </Button>
          <IconButton label="Avançar 10 palavras" hint="→" icon={ChevronsRight} onClick={() => jump(10)} />
        </div>
        <label className="flex items-center gap-3 text-sm font-semibold tabular-nums">
          <input
            type="range"
            min={rsvpSpeed.min}
            max={rsvpSpeed.max}
            step={25}
            value={wpm}
            onChange={(event) => change({ wpm: Number(event.target.value) })}
            className="w-48 accent-accent"
          />
          {wpm} palavras/min
        </label>
        <Segmented
          label="Fonte"
          value={font}
          onChange={(value) => change({ font: value })}
          options={Object.entries(rsvpFonts).map(([value, { label }]) => ({ value: value as RsvpSettings["font"], label }))}
        />
      </footer>
    </section>
  );
}
