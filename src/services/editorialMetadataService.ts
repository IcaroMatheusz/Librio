import { BlobReader, BlobWriter, TextWriter, ZipReader, type FileEntry } from "@zip.js/zip.js";
import {
  attribute,
  comicMetadata,
  epubMetadata,
  pdfEditorial,
} from "@shared/editorialParsers";
import type { Editorial } from "@shared/organization";

import { hasZipSignature } from "./archiveReaderService";

const METADATA_LIMIT = 128 * 1024;
const COVER_LIMIT = 20 * 1024 * 1024;

async function withArchive<T>(
  file: Blob,
  work: (entries: Map<string, FileEntry>) => Promise<T>,
): Promise<T> {
  const reader = new ZipReader(new BlobReader(file));
  try {
    const entries = await reader.getEntries();
    return await work(
      new Map(
        entries
          .filter((entry): entry is FileEntry => !entry.directory)
          .map((entry) => [entry.filename, entry]),
      ),
    );
  } finally {
    await reader.close();
  }
}

async function readXml(entry: FileEntry | undefined): Promise<string> {
  if (!entry || entry.uncompressedSize > METADATA_LIMIT * 8) return "";
  return entry.getData(new TextWriter());
}

async function readPackage(entries: Map<string, FileEntry>) {
  const container = await readXml(entries.get("META-INF/container.xml"));
  const rootFile = container.match(/<rootfile\b[^>]*>/i)?.[0] ?? "";
  const path = attribute(rootFile, "full-path") ?? "";
  return { path, xml: await readXml(entries.get(path)) };
}

async function readPdf(file: Blob): Promise<Editorial> {
  // Os campos do PDF são bytes, não texto UTF-8.
  const decode = async (blob: Blob) =>
    new TextDecoder("latin1").decode(await blob.arrayBuffer());
  const tail = await decode(file.slice(Math.max(0, file.size - METADATA_LIMIT)));
  const first = await decode(file.slice(0, METADATA_LIMIT));
  return pdfEditorial(first, tail);
}

export async function extractEditorial(file: Blob, format: string): Promise<Editorial> {
  try {
    if (format === "pdf") return await readPdf(file);
    if (!(await hasZipSignature(file))) return {};
    return await withArchive(file, async (entries) => {
      if (format === "epub") return epubMetadata((await readPackage(entries)).xml);
      const names = [...entries.keys()].filter(
        (name) => /(?:^|\/)comicinfo\.xml$/i.test(name) && !name.startsWith("__MACOSX/"),
      );
      return names.length === 1 ? comicMetadata(await readXml(entries.get(names[0]))) : {};
    });
  } catch {
    // Metadados são opcionais: a obra continua legível sem eles.
    return {};
  }
}

/** Ilustrações do livro, na ordem do arquivo e sem a capa. */
export async function extractEpubImages(file: Blob): Promise<Blob[]> {
  return withArchive(file, async (entries) => {
    const images: Blob[] = [];
    for (const [name, entry] of entries) {
      const extension = name.match(/\.(jpe?g|png|webp)$/i)?.[1].toLowerCase();
      // Imagens pequenas são vinhetas; nem vale abrir.
      if (!extension || /cover|capa/i.test(name) || entry.uncompressedSize < 40 * 1024 || entry.uncompressedSize > COVER_LIMIT) continue;
      images.push(await entry.getData(new BlobWriter(`image/${extension === "jpg" ? "jpeg" : extension}`)));
      if (images.length >= 80) break;
    }
    return images;
  });
}

export async function extractEpubCover(file: Blob): Promise<Blob | null> {
  return withArchive(file, async (entries) => {
    const { path, xml } = await readPackage(entries);
    const items = xml.match(/<item\b[^>]*>/gi) ?? [];
    const metaCover = (xml.match(/<meta\b[^>]*>/gi) ?? []).find(
      (tag) => attribute(tag, "name") === "cover",
    );
    const coverId = metaCover && attribute(metaCover, "content");
    const item =
      items.find((tag) => /\bcover-image\b/.test(attribute(tag, "properties") ?? "")) ??
      items.find((tag) => coverId && attribute(tag, "id") === coverId) ??
      items.find(
        (tag) =>
          /^image\//.test(attribute(tag, "media-type") ?? "") &&
          /cover|capa/i.test(attribute(tag, "href") ?? ""),
      );
    const href = item && attribute(item, "href");
    if (!href) return null;
    const url = new URL(href, `https://epub.invalid/${path}`);
    const entry = entries.get(decodeURIComponent(url.pathname.slice(1)));
    if (!entry || entry.uncompressedSize > COVER_LIMIT) return null;
    return entry.getData(new BlobWriter(attribute(item, "media-type") ?? "image/jpeg"));
  });
}
