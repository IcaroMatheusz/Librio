import type { LocalBook } from "../../shared/desktop";
import { createBookCoverPreview, prepareManualBookCover } from "../services/coverPreviewService";
import { extractEditorial, extractEpubCover } from "../services/editorialMetadataService";
import { getLocalBookFile, saveLocalBookCover } from "../services/localBooksService";
import { saveLocalMetadata, type LocalMetadata } from "./shelfData";

const MAX_BACKGROUND_BYTES = 700 * 1024 * 1024;

export function needsEnrichment(book: LocalBook, saved: LocalMetadata | undefined): boolean {
  if (!book.available || book.file_size > MAX_BACKGROUND_BYTES) return false;
  return !saved || (!book.cover_url && !saved.coverChecked);
}

export async function enrichLocalBook(book: LocalBook, saved: LocalMetadata | undefined) {
  const blob = await getLocalBookFile(book.id);
  const editorial = saved?.editorial ?? (await extractEditorial(blob, book.file_type));
  // Gravado antes da capa: um arquivo problemático não é relido a cada abertura.
  await saveLocalMetadata(book.id, { editorial, coverChecked: true });
  if (book.cover_url) return;

  const name = `capa.${book.file_type}`;
  if (book.file_type === "epub") {
    const image = await extractEpubCover(blob);
    if (image) {
      const cover = await prepareManualBookCover(new File([image], "capa", { type: image.type }));
      await saveLocalBookCover(book.id, cover);
    }
    return;
  }
  await saveLocalBookCover(book.id, await createBookCoverPreview(new File([blob], name)));
}
