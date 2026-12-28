import type { PageSize } from "./imageSize";

export type ReadingMode = "page" | "manga" | "scroll";
export type SpreadPreference = "auto" | "on" | "off";
/** Página inteira, largura da tela, altura da tela ou o tamanho do arquivo. */
export type PageFit = "page" | "width" | "height" | "original";

const isWide = ({ width, height }: PageSize) => width > height;

/**
 * Agrupa as páginas em folhas. Uma página larga já é uma folha dupla do
 * quadrinho e sempre aparece sozinha, para a arte não ser cortada ao meio.
 */
export function buildSheets(
  sizes: readonly PageSize[],
  double: boolean,
  coverAlone: boolean,
): number[][] {
  if (!double) return sizes.map((_, index) => [index]);
  const sheets: number[][] = [];
  let index = 0;
  if (coverAlone && sizes.length > 0) {
    sheets.push([0]);
    index = 1;
  }
  while (index < sizes.length) {
    const next = index + 1;
    if (isWide(sizes[index]) || next >= sizes.length || isWide(sizes[next])) {
      sheets.push([index]);
      index += 1;
    } else {
      sheets.push([index, next]);
      index += 2;
    }
  }
  return sheets;
}

export function sheetOf(sheets: readonly number[][], page: number): number {
  const found = sheets.findIndex((sheet) => sheet.includes(page));
  return Math.max(0, found);
}

/** Usa duas páginas quando cabem lado a lado sem diminuir a altura da leitura. */
export function fitsDouble(sizes: readonly PageSize[], width: number, height: number): boolean {
  const ratios = sizes
    .filter((size) => !isWide(size))
    .map((size) => size.width / size.height)
    .sort((a, b) => a - b);
  if (ratios.length < 2 || height <= 0) return false;
  return ratios[Math.floor(ratios.length / 2)] * 2 * height <= width * 1.02;
}

/** Tamanho, em pixels de CSS, de cada página da folha. */
export function measureSheet(
  pages: readonly PageSize[],
  view: { width: number; height: number },
  fit: PageFit,
  zoom: number,
): PageSize[] {
  const aspect = pages.reduce((sum, { width, height }) => sum + width / height, 0);
  const byWidth = view.width / aspect;
  const fitted = {
    page: Math.min(byWidth, view.height),
    width: byWidth,
    height: view.height,
    original: Math.max(...pages.map((page) => page.height)),
  }[fit];
  const height = Math.max(1, fitted * zoom);
  return pages.map((page) => ({
    width: Math.round((page.width / page.height) * height),
    height: Math.round(height),
  }));
}

export function percentAt(lastVisible: number, count: number): number {
  return count > 0 ? Math.round(((lastVisible + 1) / count) * 100) : 0;
}

export const pixelWidth = (width: number) =>
  Math.round(width * Math.min(window.devicePixelRatio || 1, 3));
