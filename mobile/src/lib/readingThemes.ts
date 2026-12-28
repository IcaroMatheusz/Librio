// Reading themes for books, shared by the desktop and the phone. "app" keeps the app's own light or dark.

export type ReadingTheme = 'app' | 'noite' | 'breu' | 'tinta' | 'pergaminho' | 'papel';
export type ReadingMargin = 'small' | 'normal' | 'large';
export type ReadingAlign = 'start' | 'justify';

export type ThemeColors = { background: string; text: string; heading: string; muted: string; dark: boolean };

export const readingThemeList: readonly ReadingTheme[] = ['app', 'noite', 'breu', 'tinta', 'pergaminho', 'papel'];

export const readingThemeLabels: Record<ReadingTheme, string> = {
  app: 'Do app', noite: 'Noite', breu: 'Breu', tinta: 'Tinta', pergaminho: 'Pergaminho', papel: 'Papel',
};

/** Noite, Tinta and Papel come from the brand colors; Breu is pure black for OLED screens. */
export const readingThemes: Record<Exclude<ReadingTheme, 'app'>, ThemeColors> = {
  noite: { background: '#171A27', text: '#CAD5E2', heading: '#FFFFFF', muted: '#90A1B9', dark: true },
  breu: { background: '#000000', text: '#C9C3D6', heading: '#F1ECFF', muted: '#8C84A3', dark: true },
  tinta: { background: '#211833', text: '#DDD3F5', heading: '#FFFFFF', muted: '#A99BCC', dark: true },
  pergaminho: { background: '#ECDFC4', text: '#3B2F22', heading: '#241B12', muted: '#6E5F45', dark: false },
  papel: { background: '#FFFAF0', text: '#44403B', heading: '#292524', muted: '#57534D', dark: false },
};

/** Wider margins mean a narrower column, in characters of the current font. */
export const readingWidths: Record<ReadingMargin, number> = { small: 46, normal: 38, large: 31 };

export const isReadingTheme = (value: unknown): value is ReadingTheme =>
  typeof value === 'string' && (readingThemeList as readonly string[]).includes(value);
export const isReadingMargin = (value: unknown): value is ReadingMargin =>
  value === 'small' || value === 'normal' || value === 'large';
export const isReadingAlign = (value: unknown): value is ReadingAlign => value === 'start' || value === 'justify';
