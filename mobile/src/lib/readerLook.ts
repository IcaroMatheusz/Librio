// The same choices the desktop reader offers.
export const backdrops = { ink: '#0F111A', black: '#000000', paper: '#E9E1D2' } as const;
export const textFamilies = { serif: 'Georgia,serif', sans: 'system-ui,sans-serif' } as const;
export const textLeadings = { compact: 1.5, normal: 1.7, wide: 2.05 } as const;

/** How many times a balloon grows. The screen still limits it. */
export const balloonScales = { small: 1.5, medium: 2.5, large: 3, huge: 4 } as const;

export type ReaderLook = {
  backdrop: keyof typeof backdrops; family: keyof typeof textFamilies; leading: keyof typeof textLeadings;
  /** Guided reading: each tap enlarges the next balloon. */
  balloons: boolean; balloonSize: keyof typeof balloonScales;
};

export function normalizeLook(input?: Partial<ReaderLook> | null): ReaderLook {
  const pick = <T extends object>(options: T, value: unknown, fallback: keyof T) =>
    typeof value === 'string' && Object.hasOwn(options, value) ? value as keyof T : fallback;
  return { backdrop: pick(backdrops, input?.backdrop, 'ink'), family: pick(textFamilies, input?.family, 'serif'),
    leading: pick(textLeadings, input?.leading, 'normal'),
    balloons: input?.balloons === true, balloonSize: pick(balloonScales, input?.balloonSize, 'medium') };
}
