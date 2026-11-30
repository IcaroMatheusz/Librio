import { FileMode, type File } from 'expo-file-system';
import { strFromU8 } from 'fflate';
import type { Editorial } from './organization';
import type { ReadingFormat } from './types';
import { nativeMedia } from './nativeMedia';
import { ZipBook } from './zipBook';

const metadataLimit = 128 * 1024;

function clean(value?: string, maximum = 4000) {
  return value?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (entity, code: string) => {
      const names: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
      if (code[0] !== '#') return names[code] ?? entity;
      const point = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    }).replace(/\s+/g, ' ').trim().slice(0, maximum) || undefined;
}
function value(xml: string, tag: string) {
  return clean(xml.match(new RegExp('<(?:[\\w-]+:)?' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?' + tag + '\\s*>', 'i'))?.[1]);
}
function attribute(tag: string, name: string) {
  return tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(["\'])(.*?)\\1', 'i'))?.[2];
}
export function comicMetadata(xml: string): Editorial {
  return { title: value(xml, 'Title'), author: value(xml, 'Writer'), illustrator: value(xml, 'Penciller'),
    publisher: value(xml, 'Publisher'), description: value(xml, 'Summary'), year: value(xml, 'Year'),
    series: value(xml, 'Series'), issue: value(xml, 'Number'), run: value(xml, 'Volume'), language: value(xml, 'LanguageISO') };
}

export function epubMetadata(xml: string): Editorial {
  const metas = [...xml.matchAll(/<meta\b([^>]*?)(?:\/>|>([\s\S]*?)<\/meta\s*>)/gi)];
  const collection = metas.find(([, tag]) => attribute(tag, 'property') === 'belongs-to-collection');
  const reference = collection && attribute(collection[1], 'id');
  const position = metas.find(([, tag]) => attribute(tag, 'property') === 'group-position'
    && (reference ? attribute(tag, 'refines') === '#' + reference : !attribute(tag, 'refines')));
  const calibre = (name: string) => clean(attribute(metas.find(([, tag]) => attribute(tag, 'name') === name)?.[1] ?? '', 'content'));
  const identifiers = [...xml.matchAll(/<(?:[\w-]+:)?identifier\b([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?identifier\s*>/gi)];
  const identifier = clean(identifiers[0]?.[2]);
  const isbn = identifiers.map(([, tag, id]) => attribute(tag, 'opf:scheme')?.toLowerCase() === 'isbn' || /^(?:urn:)?isbn:/i.test(id)
    ? clean(id.replace(/^(?:urn:)?isbn:/i, '')) : undefined).find(Boolean);
  return { title: value(xml, 'title'), author: value(xml, 'creator'), publisher: value(xml, 'publisher'),
    year: value(xml, 'date')?.match(/\b\d{4}\b/)?.[0], language: value(xml, 'language'),
    description: value(xml, 'description'), isbn, identifier, series: clean(collection?.[2]) ?? calibre('calibre:series'),
    issue: clean(position?.[2]) ?? calibre('calibre:series_index') };
}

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
    const text = strFromU8(await handle.readBytes(bytes), true);
    const info = text.match(/\/Info\s+(\d+)\s+(\d+)\s+R/g)?.at(-1)?.match(/\d+/g);
    if (!info) return {};
    const dictionary = text.match(new RegExp('(?:^|[\\r\\n])' + info.join('\\s+') + '\\s+obj\\s*<<(.*?)>>', 's'))?.[1];
    const field = (name: string) => clean(dictionary?.match(new RegExp('/' + name + '\\s*\\(([^()\\\\]*)\\)'))?.[1]);
    return { title: field('Title'), author: field('Author'), description: field('Subject') };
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
