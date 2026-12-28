// Tap zones shared by the desktop and the phone readers. Positions are fractions of the screen.

export type TapLayout = 'sides' | 'kindle' | 'edges' | 'l';
/** -1 goes back, 1 goes on, 'menu' shows or hides the controls. */
export type TapAction = -1 | 1 | 'menu';
export type TapZone = { x: number; y: number; width: number; height: number; action: TapAction };

export const tapLayouts: readonly TapLayout[] = ['sides', 'kindle', 'edges', 'l'];

export const tapLayoutLabels: Record<TapLayout, string> = {
  sides: 'Laterais',
  kindle: 'Kindle',
  edges: 'Bordas',
  l: 'Em L',
};

export const tapLayoutDetails: Record<TapLayout, string> = {
  sides: 'Esquerda volta, centro mostra o menu e direita avança.',
  kindle: 'Faixa estreita à esquerda volta, o resto avança e o topo mostra o menu.',
  edges: 'As duas bordas avançam, o pé do centro volta e o meio mostra o menu.',
  l: 'O topo e a esquerda voltam, o centro mostra o menu, a direita e o pé avançam.',
};

const third = 1 / 3;

/** Zones as drawn for left-to-right reading. */
const layouts: Record<TapLayout, readonly TapZone[]> = {
  sides: [
    { x: 0, y: 0, width: 0.3, height: 1, action: -1 },
    { x: 0.3, y: 0, width: 0.4, height: 1, action: 'menu' },
    { x: 0.7, y: 0, width: 0.3, height: 1, action: 1 },
  ],
  kindle: [
    { x: 0, y: 0, width: 1, height: 0.15, action: 'menu' },
    { x: 0, y: 0.15, width: 0.25, height: 0.85, action: -1 },
    { x: 0.25, y: 0.15, width: 0.75, height: 0.85, action: 1 },
  ],
  edges: [
    { x: 0, y: 0, width: 0.25, height: 1, action: 1 },
    { x: 0.25, y: 0, width: 0.5, height: 0.75, action: 'menu' },
    { x: 0.25, y: 0.75, width: 0.5, height: 0.25, action: -1 },
    { x: 0.75, y: 0, width: 0.25, height: 1, action: 1 },
  ],
  l: [
    { x: 0, y: 0, width: 1, height: third, action: -1 },
    { x: 0, y: third, width: third, height: third, action: -1 },
    { x: third, y: third, width: third, height: third, action: 'menu' },
    { x: 2 * third, y: third, width: third, height: third, action: 1 },
    { x: 0, y: 2 * third, width: 1, height: third, action: 1 },
  ],
};

export function isTapLayout(value: unknown): value is TapLayout {
  return typeof value === 'string' && (tapLayouts as readonly string[]).includes(value);
}

/**
 * The zones on screen. In manga the screen is mirrored, so the side that goes on is the left.
 * `inverted` swaps going back and going on for whoever prefers it the other way round.
 */
export function tapZones(layout: TapLayout, inverted: boolean, rtl: boolean): TapZone[] {
  return layouts[layout].map((zone) => ({
    ...zone,
    x: rtl ? 1 - zone.x - zone.width : zone.x,
    action: inverted && zone.action !== 'menu' ? (zone.action === 1 ? -1 : 1) : zone.action,
  }));
}

/** What a tap at (x, y) does, with both as fractions of the screen. */
export function tapAction(x: number, y: number, layout: TapLayout, inverted: boolean, rtl: boolean): TapAction {
  const clampedX = Math.min(0.9999, Math.max(0, x));
  const clampedY = Math.min(0.9999, Math.max(0, y));
  const zone = tapZones(layout, inverted, rtl).find((item) =>
    clampedX >= item.x && clampedX < item.x + item.width && clampedY >= item.y && clampedY < item.y + item.height);
  return zone?.action ?? 'menu';
}
