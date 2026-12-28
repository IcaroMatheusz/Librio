import { isProgressView, type ProgressView } from './progressViews';
import { isReadingAlign, isReadingMargin, isReadingTheme, type ReadingAlign, type ReadingMargin, type ReadingTheme } from './readingThemes';
import { isTapLayout, type TapLayout } from './tapZones';

// The same choices the desktop reader offers.
export const backdrops = { ink: '#0F111A', black: '#000000', paper: '#E9E1D2' } as const;
export const textFamilies = { serif: 'Georgia,serif', sans: 'system-ui,sans-serif' } as const;
export const textLeadings = { compact: 1.5, normal: 1.7, wide: 2.05 } as const;

/** How many times a balloon grows. The screen still limits it. */
export const balloonScales = { small: 1.5, medium: 2.5, large: 3, huge: 4 } as const;

/** How the enlarged balloon stands out: a lilac glow on its outline, or a blurred band of the page around it. */
export const balloonLooks = { glow: 'Luz', blur: 'Desfoque' } as const;

export const maxDim = 0.7;
export const scrollSpeeds = { min: 15, max: 240 } as const;

export type ReaderLook = {
  backdrop: keyof typeof backdrops; family: keyof typeof textFamilies; leading: keyof typeof textLeadings;
  /** Guided reading: each tap enlarges the next balloon. */
  balloons: boolean; balloonSize: keyof typeof balloonScales;
  /** Shades the rest of the page while a balloon is enlarged. */
  balloonShade: boolean;
  balloonLook: keyof typeof balloonLooks;
  /** Panel by panel: each tap enlarges the next panel. Never on together with `balloons`. */
  panels: boolean;
  /** Where each tap on the page goes back, goes on or shows the controls. */
  tapLayout: TapLayout; tapInverted: boolean;
  /** What the line under the page number tells. */
  progressView: ProgressView;
  /** The controls hide by themselves after a few seconds. */
  autoHide: boolean;
  /** At the end of a chapter, a card names the next one before it opens. */
  betweenChapters: boolean;
  /** A black layer over the page, from 0 to `maxDim`. */
  dim: number;
  /** Auto scroll speed in the scroll mode, in points per second. */
  scrollSpeed: number;
  /** Book page colors; "app" follows the app's light or dark. */
  readingTheme: ReadingTheme; readingMargin: ReadingMargin; readingAlign: ReadingAlign;
};

function within(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && value >= min && value <= max ? value : fallback;
}

export function normalizeLook(input?: Partial<ReaderLook> | null): ReaderLook {
  const pick = <T extends object>(options: T, value: unknown, fallback: keyof T) =>
    typeof value === 'string' && Object.hasOwn(options, value) ? value as keyof T : fallback;
  const layout = input?.tapLayout;
  const view = input?.progressView;
  const theme = input?.readingTheme;
  const margin = input?.readingMargin;
  const align = input?.readingAlign;
  return { backdrop: pick(backdrops, input?.backdrop, 'ink'), family: pick(textFamilies, input?.family, 'serif'),
    leading: pick(textLeadings, input?.leading, 'normal'),
    balloons: input?.balloons === true, balloonSize: pick(balloonScales, input?.balloonSize, 'medium'),
    balloonShade: input?.balloonShade !== false, balloonLook: pick(balloonLooks, input?.balloonLook, 'glow'), panels: input?.panels === true && input?.balloons !== true,
    tapLayout: isTapLayout(layout) ? layout : 'sides', tapInverted: input?.tapInverted === true,
    progressView: isProgressView(view) ? view : 'time',
    autoHide: input?.autoHide !== false, betweenChapters: input?.betweenChapters !== false,
    dim: within(input?.dim, 0, maxDim, 0), scrollSpeed: within(input?.scrollSpeed, scrollSpeeds.min, scrollSpeeds.max, 60),
    readingTheme: isReadingTheme(theme) ? theme : 'app', readingMargin: isReadingMargin(margin) ? margin : 'normal',
    readingAlign: isReadingAlign(align) ? align : 'start' };
}
