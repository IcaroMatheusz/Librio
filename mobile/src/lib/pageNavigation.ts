export type PageCommand = { page: number; kind: 'step' | 'jump' };
export const pageTransitionMs = 210;

export function pageTransition(current: number, target: number, kind: PageCommand['kind'] | undefined,
  slide: boolean, fade: boolean) {
  const changing = current > 0 && current !== target;
  return {
    direction: changing ? Math.sign(target - current) : 1,
    slide: changing && slide && kind === 'step',
    fade: changing && fade,
  };
}

export function pageAtFraction(fraction: number, total: number) {
  return 1 + Math.round(Math.max(0, Math.min(1, fraction)) * Math.max(0, total - 1));
}

export function pageFraction(page: number, total: number) {
  return total > 1 ? Math.max(0, Math.min(1, (page - 1) / (total - 1))) : 1;
}

export function residentPages(current: number, target: number, outgoing: number, direction: number, total: number, adjacentReady = false) {
  const adjacent = current && current === target ? current + direction : 0;
  const alternate = current === target && !outgoing && (adjacentReady || adjacent < 1 || adjacent > total)
    ? current - direction : 0;
  return [...new Set([target, current, adjacent, outgoing, alternate])]
    .filter((page) => page > 0 && page <= total)
    .sort((a, b) => a - b);
}
