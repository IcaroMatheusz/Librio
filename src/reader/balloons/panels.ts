import type { Box } from "./types";

/** Pixels RGBA de uma página reduzida, como devolve `getImageData`. */
export interface Pixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** Largura da cópia reduzida usada para procurar quadros e bordas. */
export const ANALYSIS_WIDTH = 420;
const INK = 64;
const MAX_DEPTH = 7;
const MIN_PANEL = 0.012;

interface Region {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A cor da calha é a mais comum na moldura da página. */
function paperColor({ width, height, data }: Pixels): [number, number, number] {
  const bins = new Map<number, number[]>();
  const band = Math.max(1, Math.round(Math.min(width, height) * 0.02));
  const add = (x: number, y: number) => {
    const k = (y * width + x) * 4;
    const key = ((data[k] >> 4) << 8) | ((data[k + 1] >> 4) << 4) | (data[k + 2] >> 4);
    const bin = bins.get(key) ?? [0, 0, 0, 0];
    bin[0]++;
    for (let c = 0; c < 3; c++) bin[c + 1] += data[k + c];
    bins.set(key, bin);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < band || y < band || x >= width - band || y >= height - band) add(x, y);
    }
  }
  const best = [...bins.values()].sort((a, b) => b[0] - a[0])[0] ?? [1, 255, 255, 255];
  return [best[1] / best[0], best[2] / best[0], best[3] / best[0]];
}

/** 1 onde há desenho, 0 onde a cor é a do papel. */
function inkMap(pixels: Pixels): Uint8Array {
  const { width, height, data } = pixels;
  const [r, g, b] = paperColor(pixels);
  const ink = new Uint8Array(width * height);
  for (let k = 0; k < width * height; k++) {
    const distance = Math.abs(data[k * 4] - r) + Math.abs(data[k * 4 + 1] - g) + Math.abs(data[k * 4 + 2] - b);
    ink[k] = distance > INK ? 1 : 0;
  }
  return ink;
}

/** Conta o desenho de cada linha (ou coluna) da região. */
function profile(ink: Uint8Array, width: number, region: Region, rows: boolean): number[] {
  const { x0, y0, x1, y1 } = region;
  const counts: number[] = [];
  if (rows) {
    for (let y = y0; y < y1; y++) {
      let sum = 0;
      for (let x = x0; x < x1; x++) sum += ink[y * width + x];
      counts.push(sum);
    }
  } else {
    for (let x = x0; x < x1; x++) {
      let sum = 0;
      for (let y = y0; y < y1; y++) sum += ink[y * width + x];
      counts.push(sum);
    }
  }
  return counts;
}

/** Encolhe a região até o primeiro e o último traço de desenho. */
function trim(ink: Uint8Array, width: number, region: Region): Region | undefined {
  const rows = profile(ink, width, region, true);
  const columns = profile(ink, width, region, false);
  const rowLimit = Math.max(1, (region.x1 - region.x0) * 0.004);
  const columnLimit = Math.max(1, (region.y1 - region.y0) * 0.004);
  const top = rows.findIndex((count) => count > rowLimit);
  const left = columns.findIndex((count) => count > columnLimit);
  if (top < 0 || left < 0) return undefined;
  const bottom = rows.findLastIndex((count) => count > rowLimit);
  const right = columns.findLastIndex((count) => count > columnLimit);
  return { x0: region.x0 + left, y0: region.y0 + top, x1: region.x0 + right + 1, y1: region.y0 + bottom + 1 };
}

/** Faixas de desenho separadas por calhas vazias de pelo menos `gap` linhas. */
function bands(counts: readonly number[], limit: number, gap: number): [number, number][] {
  const found: [number, number][] = [];
  let start = -1;
  let empty = 0;
  for (let index = 0; index <= counts.length; index++) {
    const filled = index < counts.length && counts[index] > limit;
    if (filled) {
      if (start < 0) start = index;
      empty = 0;
    } else if (start >= 0) {
      empty++;
      if (empty >= gap || index === counts.length) {
        found.push([start, index - empty + 1]);
        start = -1;
        empty = 0;
      }
    }
  }
  return found;
}

function split(ink: Uint8Array, width: number, region: Region, rows: boolean, gap: number): Region[] {
  const counts = profile(ink, width, region, rows);
  const across = rows ? region.x1 - region.x0 : region.y1 - region.y0;
  return bands(counts, Math.max(1, across * 0.004), gap).map(([from, to]) =>
    rows
      ? { x0: region.x0, y0: region.y0 + from, x1: region.x1, y1: region.y0 + to }
      : { x0: region.x0 + from, y0: region.y0, x1: region.x0 + to, y1: region.y1 },
  );
}

/**
 * Corta a página pelas calhas, primeiro na horizontal e depois na vertical,
 * como o recorte XY. A ordem das folhas já é a da leitura: de cima para baixo e,
 * em cada faixa, da esquerda para a direita (ou ao contrário, no mangá).
 */
function cut(ink: Uint8Array, width: number, region: Region, gap: number, depth: number, rtl: boolean, out: Region[]) {
  const trimmed = trim(ink, width, region);
  if (!trimmed) return;
  if (depth < MAX_DEPTH) {
    for (const rows of [true, false]) {
      const parts = split(ink, width, trimmed, rows, gap);
      if (parts.length < 2) continue;
      for (const part of rows || !rtl ? parts : [...parts].reverse()) cut(ink, width, part, gap, depth + 1, rtl, out);
      return;
    }
  }
  out.push(trimmed);
}

/**
 * Os quadros da página, em ordem de leitura e em frações da página. Uma página
 * sem calhas claras, como uma splash page, volta vazia: ela é um quadro só.
 */
export function findPanels(pixels: Pixels, rtl: boolean): Box[] {
  const { width, height } = pixels;
  if (width < 8 || height < 8) return [];
  const ink = inkMap(pixels);
  const gap = Math.max(2, Math.round(Math.min(width, height) * 0.008));
  const regions: Region[] = [];
  cut(ink, width, { x0: 0, y0: 0, x1: width, y1: height }, gap, 0, rtl, regions);
  const area = width * height;
  const panels = regions.filter(({ x0, y0, x1, y1 }) => ((x1 - x0) * (y1 - y0)) / area >= MIN_PANEL);
  if (panels.length < 2) return [];
  const pad = 0.004;
  return panels.map(({ x0, y0, x1, y1 }) => {
    const x = Math.max(0, x0 / width - pad);
    const y = Math.max(0, y0 / height - pad);
    return { x, y, width: Math.min(1, x1 / width + pad) - x, height: Math.min(1, y1 / height + pad) - y };
  });
}

/**
 * A parte da página que tem desenho, sem as margens brancas ou pretas da
 * digitalização. Volta a página inteira quando quase não há o que cortar.
 */
export function contentBox(pixels: Pixels): Box {
  const whole = { x: 0, y: 0, width: 1, height: 1 };
  const { width, height } = pixels;
  if (width < 8 || height < 8) return whole;
  const found = trim(inkMap(pixels), width, { x0: 0, y0: 0, x1: width, y1: height });
  if (!found) return whole;
  const pad = 0.01;
  const x = Math.max(0, found.x0 / width - pad);
  const y = Math.max(0, found.y0 / height - pad);
  const box = { x, y, width: Math.min(1, found.x1 / width + pad) - x, height: Math.min(1, found.y1 / height + pad) - y };
  // Cortes pequenos não valem o pulo da página mudando de tamanho.
  return box.width * box.height > 0.96 ? whole : box;
}
