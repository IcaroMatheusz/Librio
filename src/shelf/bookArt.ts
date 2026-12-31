import { bannerBand, bannerPages, bannerRatio, openingPages, spread } from "@shared/bannerArt";
import { bannerFits, bannerFrame, type BannerFrame } from "@shared/bannerFraming";

import { capturePages } from "../notebook/captures";
import { readImageSize } from "../reader/imageSize";
import { openPageSource, type PageSource } from "../reader/pageSource";
import { extractEpubCover, extractEpubImages } from "../services/editorialMetadataService";
import { readEntryFile } from "./entryFile";
import type { ShelfEntry } from "./shelfData";

export interface BannerSuggestion {
  label: string;
  image: Blob;
  frame: BannerFrame;
  /** Recorte pequeno, já enquadrado. */
  preview: Blob;
}

type Progress = (stage: string, percent: number | null) => void;

const MAX_SUGGESTIONS = 5;
const ANALYSIS_WIDTH = 340;
const PREVIEW_WIDTH = 720;

function draw(width: number, height: number, paint: (context: OffscreenCanvasRenderingContext2D) => void) {
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  paint(context);
  return { canvas, context };
}

const toBlob = (canvas: OffscreenCanvas) => canvas.convertToBlob({ type: "image/webp", quality: 0.92 });

/** Junta as imagens lado a lado, com a mesma altura. */
function row(images: readonly ImageBitmap[], width: number) {
  const ratios = images.map((image) => image.width / image.height);
  const height = width / ratios.reduce((sum, ratio) => sum + ratio, 0);
  return draw(width, height, (context) => {
    let left = 0;
    images.forEach((image, index) => {
      context.drawImage(image, left, 0, ratios[index] * height, height);
      left += ratios[index] * height;
    });
  });
}

function bandOf(images: readonly ImageBitmap[]) {
  const { canvas, context } = row(images, ANALYSIS_WIDTH);
  return bannerBand(context.getImageData(0, 0, canvas.width, canvas.height));
}

async function suggestion(label: string, image: Blob, y: number): Promise<BannerSuggestion> {
  const bitmap = await createImageBitmap(image);
  const { canvas } = draw(PREVIEW_WIDTH, PREVIEW_WIDTH / bannerRatio, (context) => {
    const { width, height } = context.canvas;
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const drawn = { width: bitmap.width * scale, height: bitmap.height * scale };
    context.drawImage(bitmap, (width - drawn.width) / 2, (height - drawn.height) * y, drawn.width, drawn.height);
  });
  bitmap.close();
  return { label, image, frame: bannerFrame({ y }), preview: await toBlob(canvas) };
}

/** Um fundo suave com as cores da capa, para obras sem página ou ilustração que sirva. */
async function coverColors(cover: Blob): Promise<BannerSuggestion[]> {
  const bitmap = await createImageBitmap(cover);
  // Encolher até poucos pixels e crescer aos poucos desfoca sem depender de filtros do navegador.
  const small = draw(16, 4, (context) => context.drawImage(bitmap, 0, 0, 16, 4));
  bitmap.close();
  // Uma primeira página de texto daria só um fundo branco.
  const { data } = small.context.getImageData(0, 0, 16, 4);
  if (data.reduce((sum, value) => sum + value, 0) / data.length > 225) return [];
  let { canvas } = small;
  while (canvas.width < 2048) {
    const smaller = canvas;
    canvas = draw(smaller.width * 2, smaller.height * 2, (context) => context.drawImage(smaller, 0, 0, context.canvas.width, context.canvas.height)).canvas;
  }
  return [await suggestion("Cores da capa", await toBlob(canvas), 0.5)];
}

const pageNames = (group: readonly number[]) =>
  group.length > 1 ? `Páginas ${group[0] + 1} a ${group.at(-1)! + 1}` : group[0] === 0 ? "Capa" : `Página ${group[0] + 1}`;

async function thumbnail(source: PageSource, page: number) {
  return createImageBitmap(await (await fetch(await source.thumbnail(page))).blob());
}

async function fromPages(source: PageSource, signal: AbortSignal, onProgress: Progress): Promise<BannerSuggestion[]> {
  const groups = bannerPages(source.sizes, Boolean(source.canvas));
  const found: { group: number[]; y: number; score: number }[] = [];
  for (const [index, group] of groups.entries()) {
    signal.throwIfAborted();
    onProgress("Escolhendo as melhores páginas", Math.round((index / groups.length) * 100));
    const images: ImageBitmap[] = [];
    try {
      for (const page of group) images.push(await thumbnail(source, page));
      const band = bandOf(images);
      // Uma página de texto ao lado de um desenho estragaria o conjunto.
      if (band && images.every((image) => bandOf([image]))) found.push({ group, ...band });
    } catch {
      // Uma página danificada não impede as outras.
    } finally {
      images.forEach((image) => image.close());
    }
  }
  const suggestions: BannerSuggestion[] = [];
  for (const { group, y } of found.sort((a, b) => b.score - a.score).slice(0, MAX_SUGGESTIONS)) {
    signal.throwIfAborted();
    onProgress("Montando os banners", null);
    suggestions.push(await suggestion(pageNames(group), await capturePages(source, group), y));
  }
  return suggestions;
}

async function fromImages(images: readonly Blob[], signal: AbortSignal): Promise<BannerSuggestion[]> {
  const found: { image: Blob; y: number; score: number }[] = [];
  for (const image of images) {
    signal.throwIfAborted();
    const size = readImageSize(new Uint8Array(await image.slice(0, 256 * 1024).arrayBuffer()));
    if (!size || !bannerFits(size.width, size.height)) continue;
    const bitmap = await createImageBitmap(image).catch(() => undefined);
    if (!bitmap) continue;
    const band = bandOf([bitmap]);
    bitmap.close();
    if (band) found.push({ image, ...band });
  }
  return Promise.all(
    found.sort((a, b) => b.score - a.score).slice(0, MAX_SUGGESTIONS).map(({ image, y }) => suggestion("Ilustração", image, y)),
  );
}

/** Banners montados só com o arquivo da obra. Nada é enviado para fora. */
export async function suggestBanners(entry: ShelfEntry, signal: AbortSignal, onProgress: Progress): Promise<BannerSuggestion[]> {
  const file = await readEntryFile(entry, onProgress);
  signal.throwIfAborted();
  if (entry.format === "epub") {
    onProgress("Procurando ilustrações", null);
    const [cover, images] = await Promise.all([extractEpubCover(file), extractEpubImages(file)]);
    const opening = spread(images.slice(0, openingPages(images.length)), 14);
    const suggestions = await fromImages(opening, signal);
    if (cover) suggestions.push(...(await coverColors(cover)));
    return suggestions;
  }
  const source = await openPageSource(entry.format, file, (percent) => onProgress("Lendo as páginas", percent));
  try {
    const suggestions = await fromPages(source, signal, onProgress);
    suggestions.push(...(await coverColors(await capturePages(source, [0]))));
    return suggestions;
  } finally {
    source.dispose();
  }
}

/** A capa na maior resolução que o arquivo tem, para recortar a logo. */
export async function readCover(entry: ShelfEntry, onProgress: Progress): Promise<Blob> {
  const file = await readEntryFile(entry, onProgress);
  if (entry.format === "epub") {
    const cover = await extractEpubCover(file);
    if (!cover) throw new Error("Este livro não traz uma capa. Escolha uma imagem de logo sua.");
    return cover;
  }
  const source = await openPageSource(entry.format, file, (percent) => onProgress("Lendo as páginas", percent));
  try {
    return await capturePages(source, [0]);
  } finally {
    source.dispose();
  }
}
