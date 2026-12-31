import { Directory, File, Paths } from 'expo-file-system';
import { openingPages, spread } from './bannerArt';
import { getLocalFile } from './local';
import { generateLocalCover } from './localCovers';
import { nativeMedia } from './nativeMedia';
import { newLibraryId } from './organization';
import { extractEpubImages, extractNativeComic, indexComicZip } from './reader';
import type { LocalBook } from './types';

export type BookArt = { uri: string; label: string };
const LIMIT = 8;
const pageLabel = (page: number) => page === 1 ? 'Capa' : `Página ${page}`;
const openings = (count: number) => spread(Array.from({ length: openingPages(count) }, (_, index) => index + 1), LIMIT);

/** A temporary folder for one opening. Whoever asks for it deletes it. */
export function bookArtFolder() {
  const folder = new Directory(Paths.cache, 'librio-book-art', newLibraryId());
  folder.create({ intermediates: true });
  return folder;
}

/** Pictures from the start of the work that can become its banner. Nothing leaves the device. */
export async function readBookArt(book: LocalBook, folder: Directory, signal: AbortSignal): Promise<BookArt[]> {
  const file = getLocalFile(book);
  if (!file) throw new Error('A cópia desta obra não está no aparelho.');
  if (book.format === 'epub') {
    return (await extractEpubImages(file.uri, folder, LIMIT, signal)).map((uri, index) => ({ uri, label: `Ilustração ${index + 1}` }));
  }
  if (book.format === 'pdf') {
    if (!nativeMedia?.openPdfPages || !nativeMedia.exportPdfPage) throw new Error('Atualize o Librio para usar as páginas deste PDF.');
    const id = `art-${newLibraryId()}`;
    const count = await nativeMedia.openPdfPages(id, file.uri);
    try {
      const art: BookArt[] = [];
      for (const page of openings(count)) {
        if (signal.aborted) break;
        const target = new File(folder, `${page}.jpg`);
        await nativeMedia.exportPdfPage(id, page, target.uri);
        art.push({ uri: target.uri, label: pageLabel(page) });
      }
      return art;
    } finally {
      nativeMedia.closePdfPages?.(id);
    }
  }
  if (book.format === 'cbz') {
    const comic = await indexComicZip(file.uri, folder);
    try {
      const art: (BookArt & { wide: boolean })[] = [];
      for (const number of openings(comic.count)) {
        if (signal.aborted) break;
        const page = await comic.getPage(number, signal);
        art.push({ uri: page.uri, label: pageLabel(number), wide: page.aspectRatio > 1.1 });
      }
      return doublesFirst(art);
    } finally {
      await comic.close();
    }
  }
  const pages = await extractNativeComic(file, folder, signal);
  if (!pages) throw new Error('As páginas deste CBR só podem ser usadas no app para Android.');
  const kept = new Set(openings(pages.length));
  const art = pages.flatMap(({ uri, aspectRatio }, index) => {
    if (kept.has(index + 1)) return [{ uri, label: pageLabel(index + 1), wide: aspectRatio > 1.1 }];
    new File(uri).delete();
    return [];
  });
  return doublesFirst(art);
}

const doublesFirst = (art: (BookArt & { wide: boolean })[]) => art.sort((left, right) => Number(right.wide) - Number(left.wide));

/** The cover to cut the logo from, as sharp as the work allows. */
export async function readCoverArt(book: LocalBook | undefined, cover: string | undefined, folder: Directory, signal: AbortSignal) {
  const file = book && !book.copyRemoved ? getLocalFile(book) : undefined;
  if (book?.format === 'pdf' && file && nativeMedia?.openPdfPages && nativeMedia.exportPdfPage) {
    const id = `art-${newLibraryId()}`;
    await nativeMedia.openPdfPages(id, file.uri);
    try {
      const target = new File(folder, 'cover.jpg');
      await nativeMedia.exportPdfPage(id, 1, target.uri);
      return target.uri;
    } finally {
      nativeMedia.closePdfPages?.(id);
    }
  }
  const found = (book && file ? await generateLocalCover(book, signal) : undefined) ?? (cover?.startsWith('file:') ? cover : undefined);
  if (!found) throw new Error('A capa desta obra não está no aparelho. Escolha uma imagem sua.');
  // A plain name in the same folder as the page: names of works carry signs that break addresses.
  const copy = new File(folder, 'cover-copy');
  await new File(found).copy(copy);
  return copy.uri;
}

/** Keeps the chosen picture with the other images picked for the library. */
export async function keepBookArt(uri: string) {
  const folder = new Directory(Paths.document, 'librio-editorial-art');
  folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, `${newLibraryId()}.${uri.split('.').pop()?.toLowerCase() ?? 'jpg'}`);
  await new File(uri).copy(target);
  return target.uri;
}
