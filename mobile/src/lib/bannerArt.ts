import { bannerMinimum } from './bannerFraming';

/** Proporção do banner na prévia e no topo da obra. */
export const bannerRatio = bannerMinimum.width / bannerMinimum.height;

type Size = { width: number; height: number };
type Pixels = Size & { data: ArrayLike<number> };

/** Só o começo da obra entra nas sugestões, para o banner não entregar o final. */
export function openingPages(count: number) {
  return Math.min(count, Math.max(8, Math.ceil(count * 0.3)));
}

/** Até `limit` itens espalhados por igual, sempre com o primeiro. */
export function spread<T>(items: readonly T[], limit: number): T[] {
  if (items.length <= limit) return [...items];
  return Array.from({ length: limit }, (_, index) => items[Math.floor(index * items.length / limit)]);
}

/**
 * Páginas que podem virar banner, das mais promissoras às demais. Páginas
 * duplas vêm antes. As estreitas demais se juntam às vizinhas, até três, para
 * a imagem não perder nitidez. `vector` marca o PDF, desenhado em qualquer largura.
 */
export function bannerPages(sizes: readonly Size[], vector: boolean, limit = 14): number[][] {
  const wide: number[][] = [];
  const others: number[][] = [];
  const end = openingPages(sizes.length);
  for (let start = 0; start < end;) {
    const group = [start];
    let width = vector ? bannerMinimum.width : sizes[start].width;
    // A capa não combina com a página seguinte.
    while (start > 0 && width < bannerMinimum.width && group.length < 3 && start + group.length < end) {
      width += sizes[start + group.length].width;
      group.push(start + group.length);
    }
    if (width >= bannerMinimum.width) {
      const double = group.length === 1 && sizes[start].width > sizes[start].height * 1.1;
      (double ? wide : others).push(group);
    }
    start += group.length;
  }
  const first = spread(wide, Math.min(limit, 8));
  return [...first, ...spread(others, limit - first.length)];
}

/**
 * A faixa mais rica da imagem, na altura do banner. `y` é o enquadramento, de 0
 * a 1. Sem resposta quando quase tudo é papel, como em uma página de texto.
 */
export function bannerBand({ width, height, data }: Pixels): { y: number; score: number } | undefined {
  const band = Math.min(height, Math.max(1, Math.round(width / bannerRatio)));
  const travel = height - band;
  const step = Math.max(1, Math.round(height / 90));
  let best: { y: number; score: number } | undefined;
  for (let top = 0; top <= travel; top += step) {
    const colors = new Map<number, number>();
    let paper = 0;
    let saturation = 0;
    let light = 0;
    let squares = 0;
    for (let at = top * width * 4; at < (top + band) * width * 4; at += 4) {
      const r = data[at], g = data[at + 1], b = data[at + 2];
      const high = Math.max(r, g, b);
      const low = Math.min(r, g, b);
      if (low > 228 || high < 18) paper += 1;
      if (high) saturation += (high - low) / high;
      const value = (r + g + b) / 3;
      light += value;
      squares += value * value;
      const color = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
      colors.set(color, (colors.get(color) ?? 0) + 1);
    }
    const total = band * width;
    const flat = Math.max(paper, ...colors.values()) / total;
    if (flat > 0.72) continue;
    const contrast = Math.sqrt(Math.max(0, squares / total - (light / total) ** 2));
    const score = 0.5 * (1 - flat) + 0.3 * Math.min(1, saturation / total * 1.6) + 0.2 * Math.min(1, contrast / 70);
    if (!best || score > best.score) best = { y: travel ? top / travel : 0.5, score };
  }
  return best;
}
