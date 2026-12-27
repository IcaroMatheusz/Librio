import { BlobReader, BlobWriter, ZipReader, type FileEntry } from "@zip.js/zip.js";
import type { PDFDocumentProxy } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

import {
  comparePageNames,
  getImageType,
  hasZipSignature,
  IMAGE_EXTENSIONS,
  withRar,
} from "../services/archiveReaderService";
import { readImageSize, type PageSize } from "./imageSize";

/** Páginas de layout fixo (quadrinhos e PDF), entregues sob demanda. */
export interface PageSource {
  readonly count: number;
  readonly sizes: readonly PageSize[];
  /** Endereço de uma imagem pronta, para quadrinhos. */
  image?(index: number): Promise<string>;
  /** Página desenhada na largura pedida, para PDFs. */
  canvas?(index: number, width: number): Promise<HTMLCanvasElement>;
  thumbnail(index: number): Promise<string>;
  dispose(): void;
}

export type SourceProgress = (percent: number) => void;

const HEADER_BYTES = 256 * 1024;
const MAX_PAGES = 5000;
const MAX_RAR_BYTES = 1.5 * 1024 * 1024 * 1024;
const THUMBNAIL_WIDTH = 176;
const IMAGE_CACHE = 14;
const CANVAS_CACHE = 6;
const MAX_CANVAS_PIXELS = 16_000_000;
const fallbackSize: PageSize = { width: 1000, height: 1540 };

/** Mapa que descarta o item usado há mais tempo. */
class RecentMap<T> {
  private items = new Map<string, T>();
  private limit: number;
  private discard: (value: T) => void;

  constructor(limit: number, discard: (value: T) => void) {
    this.limit = limit;
    this.discard = discard;
  }
  get(key: string): T | undefined {
    const value = this.items.get(key);
    if (value === undefined) return undefined;
    this.items.delete(key);
    this.items.set(key, value);
    return value;
  }
  set(key: string, value: T) {
    this.items.set(key, value);
    if (this.items.size <= this.limit) return;
    const [oldest] = this.items.keys();
    this.remove(oldest);
  }
  remove(key: string) {
    const value = this.items.get(key);
    this.items.delete(key);
    if (value !== undefined) this.discard(value);
  }
  clear() {
    for (const key of [...this.items.keys()]) this.remove(key);
  }
}

const revoke = (url: Promise<string>) => void url.then((value) => URL.revokeObjectURL(value)).catch(() => {});

async function shrink(image: ImageBitmapSource): Promise<string> {
  const bitmap = await createImageBitmap(image, {
    resizeWidth: THUMBNAIL_WIDTH,
    resizeQuality: "medium",
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
}

function comicSource(
  sizes: PageSize[],
  readPage: (index: number) => Promise<Blob>,
  close: () => void,
): PageSource {
  const images = new RecentMap<Promise<string>>(IMAGE_CACHE, revoke);
  const thumbnails = new Map<number, Promise<string>>();
  return {
    count: sizes.length,
    sizes,
    image(index) {
      const key = String(index);
      const cached = images.get(key);
      if (cached) return cached;
      const url = readPage(index).then((blob) => URL.createObjectURL(blob));
      images.set(key, url);
      url.catch(() => images.remove(key));
      return url;
    },
    thumbnail(index) {
      let thumbnail = thumbnails.get(index);
      if (!thumbnail) {
        thumbnail = readPage(index).then(shrink);
        thumbnails.set(index, thumbnail);
      }
      return thumbnail;
    },
    dispose() {
      images.clear();
      thumbnails.forEach(revoke);
      close();
    },
  };
}

async function decodedSize(blob: Blob): Promise<PageSize> {
  try {
    const bitmap = await createImageBitmap(blob);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    // A própria página mostrará o erro; o restante da edição continua legível.
    return fallbackSize;
  }
}

/** Lê o começo de uma entrada do ZIP sem descompactar a imagem inteira. */
async function readEntryHeader(archive: Blob, entry: FileEntry): Promise<Uint8Array | undefined> {
  if (entry.encrypted) return undefined;
  const local = new DataView(await archive.slice(entry.offset, entry.offset + 30).arrayBuffer());
  if (local.byteLength < 30 || local.getUint32(0, true) !== 0x04034b50) return undefined;
  const start = entry.offset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  const data = archive.slice(start, start + Math.min(entry.compressedSize, HEADER_BYTES));
  if (entry.compressionMethod === 0) return new Uint8Array(await data.arrayBuffer());
  if (entry.compressionMethod !== 8) return undefined;

  const reader = data.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < HEADER_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
  } catch {
    // O trecho foi cortado de propósito: o fim abrupto do fluxo é esperado.
  }
  void reader.cancel().catch(() => {});
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

function requirePages(count: number, format: string) {
  if (count === 0) throw new Error(`Este ${format} não contém páginas de imagem compatíveis.`);
  if (count > MAX_PAGES) throw new Error(`Este ${format} contém páginas demais para o leitor.`);
}

async function openZipComic(archive: Blob, onProgress: SourceProgress): Promise<PageSource> {
  const reader = new ZipReader(new BlobReader(archive));
  try {
    const entries = (await reader.getEntries())
      .filter(
        (entry): entry is FileEntry =>
          !entry.directory &&
          IMAGE_EXTENSIONS.test(entry.filename) &&
          !entry.filename.startsWith("__MACOSX/"),
      )
      .sort((first, second) => comparePageNames(first.filename, second.filename));
    requirePages(entries.length, "CBZ");

    const readPage = (index: number) =>
      entries[index].getData(new BlobWriter(getImageType(entries[index].filename)));
    const sizes: PageSize[] = [];
    for (let start = 0; start < entries.length; start += 8) {
      const batch = entries.slice(start, start + 8);
      sizes.push(
        ...(await Promise.all(
          batch.map(async (entry, position) => {
            const header = await readEntryHeader(archive, entry).catch(() => undefined);
            return (
              (header && readImageSize(header)) ??
              readPage(start + position).then(decodedSize, () => fallbackSize)
            );
          }),
        )),
      );
      onProgress(Math.round((sizes.length / entries.length) * 100));
    }
    return comicSource(sizes, readPage, () => void reader.close());
  } catch (error) {
    await reader.close();
    throw error;
  }
}

async function openRarComic(archive: Blob, onProgress: SourceProgress): Promise<PageSource> {
  if (archive.size > MAX_RAR_BYTES) {
    throw new Error("Este CBR é grande demais para abrir. Converta-o para CBZ e tente de novo.");
  }
  return withRar(archive, async (extractor) => {
    const headers = Array.from(extractor.getFileList().fileHeaders).filter(
      (header) =>
        !header.flags.directory && IMAGE_EXTENSIONS.test(header.name) && !header.name.startsWith("__MACOSX/"),
    );
    requirePages(headers.length, "CBR");

    // RAR sólido só abre em sequência: extraímos tudo, e o Chromium guarda os blobs em disco.
    const names = new Set(headers.map(({ name }) => name));
    const pages: { name: string; blob: Blob; size: PageSize }[] = [];
    const extracted = extractor.extract({
      files: (header) => !header.flags.directory && names.has(header.name),
    });
    for (const { fileHeader, extraction } of extracted.files) {
      if (!extraction) throw new Error(`A página “${fileHeader.name}” deste CBR está danificada.`);
      const blob = new Blob([new Uint8Array(extraction)], { type: getImageType(fileHeader.name) });
      pages.push({
        name: fileHeader.name,
        blob,
        size: readImageSize(extraction) ?? (await decodedSize(blob)),
      });
      onProgress(Math.round((pages.length / headers.length) * 100));
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
    requirePages(pages.length, "CBR");
    pages.sort((first, second) => comparePageNames(first.name, second.name));
    return comicSource(
      pages.map(({ size }) => size),
      async (index) => pages[index].blob,
      () => pages.splice(0),
    );
  });
}

async function openPdf(file: Blob, onProgress: SourceProgress): Promise<PageSource> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    wasmUrl: `${import.meta.env.BASE_URL}pdfjs/`,
    canvasMaxAreaInBytes: MAX_CANVAS_PIXELS * 4,
  });
  let pdf: PDFDocumentProxy;
  const sizes: PageSize[] = [];
  try {
    pdf = await task.promise;
    for (let start = 1; start <= pdf.numPages; start += 24) {
      const numbers = Array.from(
        { length: Math.min(24, pdf.numPages - start + 1) },
        (_, index) => start + index,
      );
      sizes.push(
        ...(await Promise.all(
          numbers.map(async (number) => {
            const page = await pdf.getPage(number);
            const { width, height } = page.getViewport({ scale: 1 });
            return { width, height };
          }),
        )),
      );
      onProgress(Math.round((sizes.length / pdf.numPages) * 100));
    }
  } catch (error) {
    await task.destroy();
    throw error;
  }

  async function draw(index: number, width: number) {
    const page = await pdf.getPage(index + 1);
    const base = page.getViewport({ scale: 1 });
    const limit = Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height));
    const viewport = page.getViewport({ scale: Math.min(width / base.width, limit) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvas, viewport }).promise;
    page.cleanup();
    return canvas;
  }

  const canvases = new RecentMap<Promise<HTMLCanvasElement>>(
    CANVAS_CACHE,
    (canvas) =>
      void canvas
        .then((value) => {
          value.width = 0;
          value.height = 0;
        })
        .catch(() => {}),
  );
  const thumbnails = new Map<number, Promise<string>>();
  return {
    count: pdf.numPages,
    sizes,
    canvas(index, width) {
      const key = `${index}@${width}`;
      const cached = canvases.get(key);
      if (cached) return cached;
      const canvas = draw(index, width);
      canvases.set(key, canvas);
      canvas.catch(() => canvases.remove(key));
      return canvas;
    },
    thumbnail(index) {
      let thumbnail = thumbnails.get(index);
      if (!thumbnail) {
        thumbnail = draw(index, THUMBNAIL_WIDTH * 1.5).then(shrink);
        thumbnails.set(index, thumbnail);
      }
      return thumbnail;
    },
    dispose() {
      canvases.clear();
      thumbnails.forEach(revoke);
      void task.destroy();
    },
  };
}

export async function openPageSource(
  format: string,
  file: Blob,
  onProgress: SourceProgress,
): Promise<PageSource> {
  if (format === "pdf") return openPdf(file, onProgress);
  // Muitos arquivos .cbr são, na verdade, ZIP.
  return (await hasZipSignature(file)) ? openZipComic(file, onProgress) : openRarComic(file, onProgress);
}
