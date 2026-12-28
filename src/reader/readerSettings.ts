import { useCallback, useState } from "react";

import { isProgressView, type ProgressView } from "@shared/progressViews";
import { tapLayouts, type TapLayout } from "@shared/tapZones";

import type { PageFit, ReadingMode, SpreadPreference } from "./layout";

export type ReaderBackdrop = "ink" | "black" | "paper";
export type PageTurn = "none" | "fade" | "slide" | "flip";
/** Como o balão em destaque se separa da página: brilho lilás ou um contorno borrado. */
export type BalloonLook = "glow" | "blur";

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
  /** Escurece a página em volta do balão em destaque. */
  balloonShade: boolean;
  /** Destaque do balão: brilho lilás ou contorno desfocado. */
  balloonLook: BalloonLook;
  /** Onde cada toque ou clique na página volta, avança ou mostra o menu. */
  tapLayout: TapLayout;
  /** Troca os lados de voltar e avançar. */
  tapInverted: boolean;
  /** O que o indicador de progresso do rodapé mostra. */
  progressView: ProgressView;
  /** Os controles somem sozinhos depois de um tempo sem mexer. */
  autoHide: boolean;
  /** No fim da edição, mostra a próxima antes de abrir. Desligado, abre direto. */
  betweenEditions: boolean;
  /** Escurece a tela por cima da página, de 0 (nada) a 0.7. */
  dim: number;
  /** Velocidade da rolagem automática, em pixels por segundo. */
  scrollSpeed: number;
  /** Quadro a quadro: cada avanço mostra o próximo quadro ampliado. */
  panels: boolean;
  /** Tira as margens vazias da digitalização. */
  crop: boolean;
  /** Sombra de lombada entre as duas páginas da folha dupla. */
  spine: boolean;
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
  balloonShade: true,
  balloonLook: "glow",
  tapLayout: "sides",
  tapInverted: false,
  progressView: "time",
  autoHide: true,
  betweenEditions: true,
  dim: 0,
  scrollSpeed: 60,
  panels: false,
  crop: false,
  spine: false,
};

export const SCROLL_SPEEDS = { min: 15, max: 240 };
export const MAX_DIM = 0.7;

const choices: { [Key in keyof ReaderSettings]?: readonly unknown[] } = {
  mode: ["page", "manga", "scroll"],
  spread: ["auto", "on", "off"],
  coverAlone: [true, false],
  fit: ["page", "width", "height", "original"],
  backdrop: ["ink", "black", "paper"],
  turn: ["none", "fade", "slide", "flip"],
  balloons: [true, false],
  balloonScale: BALLOON_SIZES.map(({ scale }) => scale),
  balloonShade: [true, false],
  balloonLook: ["glow", "blur"],
  tapLayout: tapLayouts,
  tapInverted: [true, false],
  autoHide: [true, false],
  betweenEditions: [true, false],
  panels: [true, false],
  crop: [true, false],
  spine: [true, false],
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
  if (isProgressView(saved.progressView)) settings.progressView = saved.progressView;
  const dim = Number(saved.dim);
  if (dim >= 0 && dim <= MAX_DIM) settings.dim = dim;
  const speed = Number(saved.scrollSpeed);
  if (speed >= SCROLL_SPEEDS.min && speed <= SCROLL_SPEEDS.max) settings.scrollSpeed = speed;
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
