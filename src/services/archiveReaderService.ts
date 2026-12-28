import { BlobReader, BlobWriter, ZipReader, type FileEntry } from "@zip.js/zip.js";
import unrarWasmUrl from "node-unrar-js/esm/js/unrar.wasm?url";

import { extractSevenZip, hasSevenZipSignature } from "./sevenZip";

export const IMAGE_EXTENSIONS = /\.(avif|bmp|gif|jpe?g|png|webp)$/i;
const MAX_COVER_SIZE = 50 * 1024 * 1024;

export interface ArchivePage {
  name: string;
  blob: Blob;
}

export type ArchiveProgress = (completed: number, total: number) => void;

export function getImageType(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase();
  if (extension === "jpg") return "image/jpeg";
  return `image/${extension ?? "jpeg"}`;
}

export function comparePageNames(first: string, second: string): number {
  return first.localeCompare(second, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

export async function hasZipSignature(archive: Blob): Promise<boolean> {
  const signature = new Uint8Array(await archive.slice(0, 4).arrayBuffer());
  return (
    signature[0] === 0x50 &&
    signature[1] === 0x4b &&
    ((signature[2] === 0x03 && signature[3] === 0x04) ||
      (signature[2] === 0x05 && signature[3] === 0x06) ||
      (signature[2] === 0x07 && signature[3] === 0x08))
  );
}

async function openRar(archive: Blob) {
  const [{ createExtractorFromData }, wasmResponse] = await Promise.all([
    import("node-unrar-js/esm/index.esm.js"),
    fetch(unrarWasmUrl),
  ]);
  if (!wasmResponse.ok) {
    throw new Error("Não foi possível carregar o leitor de arquivos CBR.");
  }

  const wasmBinary = await wasmResponse.arrayBuffer();
  return createExtractorFromData({
    data: await archive.arrayBuffer(),
    wasmBinary,
  });
}

let rarQueue: Promise<unknown> = Promise.resolve();

/**
 * O node-unrar-js mantém um único extrator global: abrir outro CBR no meio de
 * uma extração corrompe a primeira. Por isso, um arquivo por vez.
 */
export function withRar<T>(
  archive: Blob,
  use: (extractor: Awaited<ReturnType<typeof openRar>>) => T | Promise<T>,
): Promise<T> {
  const task = rarQueue.then(async () => use(await openRar(archive)));
  rarQueue = task.catch(() => {});
  return task;
}

async function extractFirstCbzPage(archive: Blob, onProgress?: ArchiveProgress): Promise<ArchivePage> {
  const reader = new ZipReader(new BlobReader(archive));

  try {
    const entries = await reader.getEntries();
    const firstImage = entries
      .filter(
        (entry): entry is FileEntry => entry.directory === false && IMAGE_EXTENSIONS.test(entry.filename),
      )
      .sort((first, second) => comparePageNames(first.filename, second.filename))[0];

    if (!firstImage) {
      throw new Error("Este CBZ não contém páginas de imagem compatíveis.");
    }
    if ((firstImage.uncompressedSize ?? 0) > MAX_COVER_SIZE) {
      throw new Error("A primeira página deste CBZ é grande demais para gerar a capa.");
    }

    return {
      name: firstImage.filename,
      blob: await firstImage.getData(new BlobWriter(), {
        onprogress: (completed, total) => {
          onProgress?.(completed, total);
        },
      }),
    };
  } finally {
    await reader.close();
  }
}

async function extractFirstSevenZipPage(archive: Blob, onProgress?: ArchiveProgress): Promise<ArchivePage> {
  onProgress?.(0, 1);
  let page: ArchivePage | undefined;
  await extractSevenZip(
    archive,
    IMAGE_EXTENSIONS,
    (name, bytes) => {
      page = { name, blob: new Blob([bytes], { type: getImageType(name) }) };
    },
    true,
  );
  if (!page) throw new Error("Este CBR não contém páginas de imagem compatíveis.");
  onProgress?.(1, 1);
  return page;
}

async function extractFirstCbrPage(archive: Blob, onProgress?: ArchiveProgress): Promise<ArchivePage> {
  if (await hasZipSignature(archive)) {
    return extractFirstCbzPage(archive, onProgress);
  }
  if (await hasSevenZipSignature(archive)) return extractFirstSevenZipPage(archive, onProgress);

  onProgress?.(0, 1);
  return withRar(archive, (extractor) => {
    const firstImage = Array.from(extractor.getFileList().fileHeaders)
      .filter((header) => !header.flags.directory && IMAGE_EXTENSIONS.test(header.name))
      .sort((first, second) => comparePageNames(first.name, second.name))[0];

    if (!firstImage) {
      throw new Error("Este CBR não contém páginas de imagem compatíveis.");
    }
    if (firstImage.unpSize > MAX_COVER_SIZE) {
      throw new Error("A primeira página deste CBR é grande demais para gerar a capa.");
    }

    const extractedFiles = extractor.extract({
      files: (header) => !header.flags.directory && header.name === firstImage.name,
    });
    const extractedCover = extractedFiles.files.next().value;
    if (!extractedCover?.extraction || extractedCover.fileHeader.flags.directory) {
      throw new Error("Não foi possível extrair a primeira página deste CBR.");
    }

    const imageBytes = new Uint8Array(extractedCover.extraction.length);
    imageBytes.set(extractedCover.extraction);
    onProgress?.(1, 1);
    return {
      name: extractedCover.fileHeader.name,
      blob: new Blob([imageBytes], {
        type: getImageType(extractedCover.fileHeader.name),
      }),
    };
  });
}

export async function extractFirstComicPage(
  fileType: string,
  archive: Blob,
  onProgress?: ArchiveProgress,
): Promise<ArchivePage> {
  // A extensão nem sempre diz a verdade: quem decide é o conteúdo.
  if (fileType === "CBZ" && (await hasZipSignature(archive))) return extractFirstCbzPage(archive, onProgress);
  if (fileType === "CBZ" || fileType === "CBR") return extractFirstCbrPage(archive, onProgress);
  throw new Error("Este formato não é um arquivo de quadrinhos compatível.");
}
