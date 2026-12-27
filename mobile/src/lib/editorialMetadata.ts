import { FileMode, type File } from 'expo-file-system';
import { strFromU8 } from 'fflate';
import { attribute, comicMetadata, epubMetadata, pdfEditorial } from './editorialParsers';
import type { Editorial } from './organization';
import type { ReadingFormat } from './types';
import { nativeMedia } from './nativeMedia';
import { ZipBook } from './zipBook';

const metadataLimit = 128 * 1024;

export { comicMetadata, epubMetadata, pdfEditorial };

async function archiveMetadata(file: File, format: 'epub' | 'cbz') {
  const archive = await ZipBook.open(file.uri, 4 * 1024 * 1024);
  try {
    const read = async (name?: string) => {
      if (!name) return '';
      const entry = archive.entries.get(name);
      if (!entry || entry.size > metadataLimit || entry.compressed > metadataLimit) return '';
      const bytes = await archive.read(name);
      return bytes ? strFromU8(bytes) : '';
    };
    if (format === 'cbz') {
      const names = [...archive.entries.keys()].filter((name) => /(?:^|\/)comicinfo\.xml$/i.test(name) && !name.startsWith('__MACOSX/'));
      return names.length === 1 ? comicMetadata(await read(names[0])) : {};
    }
    const container = await read('META-INF/container.xml');
    const tag = container.match(/<rootfile\b[^>]*>/i)?.[0] ?? '';
    return epubMetadata(await read(attribute(tag, 'full-path')));
  } finally { archive.close(); }
}

async function pdfMetadata(file: File) {
  const handle = file.open(FileMode.ReadOnly);
  try {
    const bytes = Math.min(file.size, metadataLimit);
    handle.offset = file.size - bytes;
    const tail = strFromU8(await handle.readBytes(bytes), true);
    handle.offset = 0;
    const first = file.size > bytes ? strFromU8(await handle.readBytes(bytes), true) : tail;
    return pdfEditorial(first, tail);
  } finally { handle.close(); }
}

export async function extractEditorial(file: File, format: ReadingFormat): Promise<Editorial> {
  try {
    if (format === 'epub' || format === 'cbz') return await archiveMetadata(file, format);
    if (format === 'pdf') return await pdfMetadata(file);
    const xml = await nativeMedia?.readComicMetadata?.(file.uri);
    return xml ? comicMetadata(xml) : {};
  } catch { return {}; }
}
