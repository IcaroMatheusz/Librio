import { useCallback, useState } from "react";

import type { PageFit, ReadingMode, SpreadPreference } from "./layout";

export type ReaderBackdrop = "ink" | "black" | "paper";
export type PageTurn = "none" | "fade" | "slide";

export interface ReaderSettings {
  mode: ReadingMode;
  spread: SpreadPreference;
  coverAlone: boolean;
  fit: PageFit;
  backdrop: ReaderBackdrop;
  turn: PageTurn;
  /** Largura da coluna no modo Rolagem, em % da janela. */
  scrollWidth: number;
  /** Leitura guiada: cada avanço aumenta o próximo balão. */
  balloons: boolean;
  /** Quantas vezes o balão cresce. */
  balloonScale: number;
}

export const BALLOON_SIZES = [
  { scale: 1.5, label: "Pequeno" },
  { scale: 2.5, label: "Médio" },
  { scale: 3, label: "Grande" },
  { scale: 4, label: "Enorme" },
];

const KEY = "librio:reader-settings:v2";
const MODES_KEY = "librio:reader-modes:v1";

const defaults: ReaderSettings = {
  mode: "page",
  spread: "auto",
  coverAlone: true,
  fit: "page",
  backdrop: "ink",
  turn: "fade",
  scrollWidth: 60,
  balloons: false,
  balloonScale: 2.5,
};

const choices: { [Key in keyof ReaderSettings]?: readonly unknown[] } = {
  mode: ["page", "manga", "scroll"],
  spread: ["auto", "on", "off"],
  coverAlone: [true, false],
  fit: ["page", "width"],
  backdrop: ["ink", "black", "paper"],
  turn: ["none", "fade", "slide"],
  balloons: [true, false],
  balloonScale: BALLOON_SIZES.map(({ scale }) => scale),
};

function read(key: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function write(key: string, value: object) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Sem espaço, a preferência vale apenas nesta leitura.
  }
}

function load(scope: string): ReaderSettings {
  const saved = read(KEY);
  const settings: Record<string, unknown> = { ...defaults };
  for (const [key, allowed] of Object.entries(choices)) {
    if (allowed.includes(saved[key])) settings[key] = saved[key];
  }
  const width = Number(saved.scrollWidth);
  if (width >= 30 && width <= 100) settings.scrollWidth = width;
  const mode = read(MODES_KEY)[scope];
  if (choices.mode!.includes(mode)) settings.mode = mode;
  return settings as unknown as ReaderSettings;
}

/**
 * Preferências do leitor. O sentido de leitura é lembrado por obra ou coleção,
 * para um mangá não inverter o próximo quadrinho ocidental.
 */
export function useReaderSettings(scope: string) {
  const [settings, setSettings] = useState(() => load(scope));
  const update = useCallback(
    (change: Partial<ReaderSettings>) => {
      setSettings((current) => {
        const next = { ...current, ...change };
        write(KEY, { ...next, mode: next.mode === "manga" ? "page" : next.mode });
        if (change.mode) write(MODES_KEY, { ...read(MODES_KEY), [scope]: change.mode });
        return next;
      });
    },
    [scope],
  );
  return { settings, update };
}
