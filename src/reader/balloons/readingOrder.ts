import type { Box } from "./types";

const WIDTH = 500;
const SLOPES = Array.from({ length: 13 }, (_, index) => (index - 6) * 0.035);
const MIN_SCORE = 0.78;
const MAX_DEPTH = 8;
const EDGE_CONTRAST = 26;

/** Linha entre quadros: `at` é a posição no meio da página, e `slope`, a inclinação. */
interface Cut {
  across: boolean;
  at: number;
  slope: number;
}
type Region = readonly (readonly [Cut, -1 | 1])[];

/**
 * Ordem de leitura. Procura a melhor divisória, reta ou inclinada, que separa os
 * balões em dois grupos e repete em cada grupo; dentro do quadro, lê por linhas.
 */
export function readingOrder<T extends Box>(page: ImageBitmap, balloons: readonly T[], rtl: boolean): T[] {
  if (balloons.length < 2) return [...balloons];
  const W = WIDTH;
  const H = Math.max(16, Math.round((page.height * W) / page.width));
  const context = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(page, 0, 0, W, H);
  const { data } = context.getImageData(0, 0, W, H);
  const size = W * H;
  const light = new Float32Array(size);
  for (let k = 0; k < size; k++) light[k] = 0.3 * data[k * 4] + 0.59 * data[k * 4 + 1] + 0.11 * data[k * 4 + 2];

  // Contraste perpendicular: molduras e divisórias formam bordas contínuas.
  const edgesAcross = new Uint8Array(size);
  const edgesDown = new Uint8Array(size);
  const isEdge = (k: number, one: number) => {
    const before = (light[k - 3 * one] + light[k - 2 * one]) / 2;
    const after = (light[k + 2 * one] + light[k + 3 * one]) / 2;
    return Math.max(Math.abs(before - after), Math.abs(light[k] - before)) > EDGE_CONTRAST ? 1 : 0;
  };
  for (let y = 3; y < H - 3; y++) {
    for (let x = 3; x < W - 3; x++) {
      const k = y * W + x;
      edgesAcross[k] = isEdge(k, W);
      edgesDown[k] = isEdge(k, 1);
    }
  }
  /** 1 = preto, 2 = branco: as cores de divisória. */
  const flat = (k: number) => (k < 0 || k >= size ? 0 : light[k] < 26 ? 1 : light[k] > 236 ? 2 : 0);

  const covered = new Uint8Array(size);
  for (const { x, y, width, height } of balloons) {
    const right = Math.min(W - 1, (x + width) * W + 2);
    const bottom = Math.min(H - 1, (y + height) * H + 2);
    for (let row = Math.max(0, Math.floor(y * H) - 2); row <= bottom; row++) {
      for (let column = Math.max(0, Math.floor(x * W) - 2); column <= right; column++) covered[row * W + column] = 1;
    }
  }

  const centerX = (box: Box) => (box.x + box.width / 2) * W;
  const centerY = (box: Box) => (box.y + box.height / 2) * H;
  const side = ({ across, at, slope }: Cut, x: number, y: number) =>
    across ? y - (at + slope * (x - W / 2)) : x - (at + slope * (y - H / 2));

  function byRows(group: readonly T[]): T[] {
    const rows: T[][] = [];
    for (const box of [...group].sort((a, b) => centerY(a) - centerY(b))) {
      const last = rows.at(-1)?.at(-1);
      if (last && Math.abs(centerY(box) - centerY(last)) < 0.4 * H * Math.min(box.height, last.height)) rows.at(-1)!.push(box);
      else rows.push([box]);
    }
    return rows.flatMap((row) => row.sort((a, b) => (a.x - b.x) * (rtl ? -1 : 1)));
  }

  /** Quanto a linha parece uma divisória dentro da região, de 0 a cerca de 1. */
  function score(cut: Cut, region: Region): number | undefined {
    const { across, at, slope } = cut;
    const length = across ? W : H;
    const depth = across ? H : W;
    const edges = across ? edgesAcross : edgesDown;
    const step = across ? W : 1;
    let total = 0;
    let hidden = 0;
    let onEdge = 0;
    const on = [0, 0, 0];
    const before = [0, 0, 0];
    const after = [0, 0, 0];
    for (let along = 2; along < length - 2; along += 2) {
      const offset = Math.round(at + slope * (along - length / 2));
      if (offset < 2 || offset >= depth - 2) continue;
      const x = across ? along : offset;
      const y = across ? offset : along;
      if (region.some(([other, sign]) => side(other, x, y) * sign < 0)) continue;
      const k = y * W + x;
      if (covered[k]) {
        hidden++;
        continue;
      }
      total++;
      if (edges[k] || edges[k - step] || edges[k + step]) onEdge++;
      on[flat(k)]++;
      before[flat(k - 7 * step)]++;
      after[flat(k + 7 * step)]++;
    }
    if (total < 18 || hidden > total * 1.2) return undefined;
    // Uma faixa lisa só é divisória se não fizer parte de um fundo liso maior.
    const plain = (color: 1 | 2) =>
      on[color] / total - Math.max(0, Math.min(before[color], after[color]) / total - 0.72) * 2;
    const base = Math.max(onEdge / total, Math.max(plain(1), plain(2)) - 0.06);
    return base - Math.abs(slope) * 0.12 + (across ? 0.03 : 0);
  }

  function arrange(group: readonly T[], region: Region): T[] {
    if (group.length < 2 || region.length > MAX_DEPTH) return byRows(group);
    let best: Cut | undefined;
    let bestScore = MIN_SCORE;
    for (const across of [true, false]) {
      const depth = across ? H : W;
      for (const slope of SLOPES) {
        for (let at = 8; at < depth - 8; at++) {
          const cut = { across, at, slope };
          let above = 0;
          let crosses = false;
          for (const box of group) {
            const distance = side(cut, centerX(box), centerY(box));
            // A linha não pode atravessar o miolo de um balão.
            if (Math.abs(distance) < (across ? box.height * H : box.width * W) * 0.3) {
              crosses = true;
              break;
            }
            if (distance < 0) above++;
          }
          if (crosses || above === 0 || above === group.length) continue;
          const value = score(cut, region);
          if (value === undefined || value < bestScore) continue;
          if (best && value === bestScore) continue;
          best = cut;
          bestScore = value;
        }
      }
    }
    if (!best) return byRows(group);
    const cut = best;
    const first = arrange(group.filter((box) => side(cut, centerX(box), centerY(box)) < 0), [...region, [cut, -1]]);
    const second = arrange(group.filter((box) => side(cut, centerX(box), centerY(box)) >= 0), [...region, [cut, 1]]);
    return !cut.across && rtl ? [...second, ...first] : [...first, ...second];
  }

  return arrange(balloons, []);
}
