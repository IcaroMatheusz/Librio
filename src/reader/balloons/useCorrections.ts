import { useCallback, useState } from "react";

import type { Box } from "./types";

const KEY = "librio:balloons:v1:";

export type Corrections = Readonly<Record<number, readonly Box[]>>;

const round = (value: number) => Math.round(value * 1e4) / 1e4;
const isFraction = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= 1;

function load(work: string): Corrections {
  const corrections: Record<number, Box[]> = {};
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY + work) ?? "{}");
    for (const [page, boxes] of Object.entries(saved as Record<string, unknown>)) {
      if (!Array.isArray(boxes)) continue;
      corrections[Number(page)] = boxes
        .filter((box): box is number[] => Array.isArray(box) && box.length === 4 && box.every(isFraction))
        .map(([x, y, width, height]) => ({ x, y, width, height }));
    }
  } catch {
    // Correções ilegíveis voltam a ser automáticas.
  }
  return corrections;
}

/** Balões corrigidos à mão, na ordem de leitura, guardados neste computador por obra e página. */
export function useCorrections(work: string) {
  const [corrections, setCorrections] = useState(() => load(work));

  /** Sem balões informados, a página volta ao automático. Devolve se conseguiu guardar. */
  const save = useCallback(
    (page: number, boxes: readonly Box[] | undefined): boolean => {
      const next: Record<number, readonly Box[]> = { ...corrections };
      if (boxes) {
        next[page] = boxes.map(({ x, y, width, height }) => ({
          x: round(x),
          y: round(y),
          width: round(width),
          height: round(height),
        }));
      } else delete next[page];
      setCorrections(next);
      try {
        const pages = Object.entries(next).map(([index, list]) => [
          index,
          list.map(({ x, y, width, height }) => [x, y, width, height]),
        ]);
        if (pages.length > 0) localStorage.setItem(KEY + work, JSON.stringify(Object.fromEntries(pages)));
        else localStorage.removeItem(KEY + work);
        return true;
      } catch {
        return false;
      }
    },
    [corrections, work],
  );

  return { corrections, save };
}
