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
  const year = value(xml, 'Year');
  const month = value(xml, 'Month');
  const day = value(xml, 'Day');
  const hasMonth = month && /^\d{1,2}$/.test(month) && Number(month) >= 1 && Number(month) <= 12;
  const hasDay = hasMonth && day && /^\d{1,2}$/.test(day) && Number(day) >= 1 && Number(day) <= 31;
  const date = year && /^\d{4}$/.test(year) ? [year, hasMonth ? month.padStart(2, '0') : undefined,
    hasDay ? day.padStart(2, '0') : undefined].filter(Boolean).join('-') : undefined;
  return { title: value(xml, 'Title'), author: value(xml, 'Writer'), illustrator: value(xml, 'Penciller'),
    publisher: value(xml, 'Publisher'), description: value(xml, 'Summary'), year, date,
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
  const date = value(xml, 'date')?.match(/\b\d{4}(?:-\d{2}(?:-\d{2})?)?/)?.[0];
  return { title: value(xml, 'title'), author: value(xml, 'creator'), publisher: value(xml, 'publisher'),
    year: date?.slice(0, 4), date, language: value(xml, 'language'),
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

function pdfString(token: string) {
  const bytes = token.startsWith('<') ? (token.slice(1, -1).replace(/\s+/g, '').match(/.{1,2}/g) ?? [])
    .map((pair) => Number.parseInt(pair.padEnd(2, '0'), 16)) : [...token.slice(1, -1)
      .replace(/\\([0-7]{1,3}|\r\n|[\s\S])/g, (_, escaped: string) => {
        const controls: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '\r': '', '\n': '', '\r\n': '' };
        return /^[0-7]/.test(escaped) ? String.fromCharCode(Number.parseInt(escaped, 8) & 255) : controls[escaped] ?? escaped;
      })].map((character) => character.charCodeAt(0));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) text += String.fromCharCode(bytes[i] * 256 + bytes[i + 1]);
    return clean(text);
  }
  return clean(String.fromCharCode(...bytes.slice(0, 4000)));
}

export function pdfEditorial(first: string, tail: string): Editorial {
  const info = tail.match(/\/Info\s+(\d+)\s+(\d+)\s+R/g)?.at(-1)?.match(/\d+/g);
  const object = info && new RegExp('(?:^|[\\r\\n])' + info.join('\\s+') + '\\s+obj\\s*<<([\\s\\S]*?)\\bendobj\\b');
  const dictionary = object && (tail.match(object)?.[1] ?? first.match(object)?.[1]);
  function field(name: string) {
    const token = dictionary?.match(new RegExp('/' + name + '\\s*(\\((?:\\\\[\\s\\S]|[^\\\\()]){0,4096}\\)|<[a-fA-F0-9\\s]{1,8192}>)'))?.[1];
    return token ? pdfString(token) : undefined;
  }
  const xml = [first, tail].map((part) => part.match(/<(?:x:)?xmpmeta\b[\s\S]*?<\/(?:x:)?xmpmeta>/i)?.[0]).find(Boolean) ?? '';
  const rawDate = value(xml, 'CreateDate') ?? field('CreationDate');
  const parts = rawDate?.match(/(?:D:)?(\d{4})-?(\d{2})?-?(\d{2})?/);
  const date = parts?.slice(1).filter(Boolean).join('-');
  return { title: value(xml, 'title') ?? field('Title'), author: value(xml, 'creator') ?? field('Author'),
    description: value(xml, 'description') ?? field('Subject'), publisher: value(xml, 'publisher') ?? field('Publisher'),
    year: date?.slice(0, 4), date };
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
