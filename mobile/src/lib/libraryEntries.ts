import { compareChapterTitles } from './chapterNavigation';
import type { Checkpoint } from './readingHistory';
import { getReadingFormat, type Book, type LocalBook, type ReadingFormat } from './types';

export type ReadingFilter = 'all' | 'reading' | 'completed' | 'unstarted';
export type LibraryFilters = {
  location: 'all' | 'local' | 'cloud' | 'both';
  format: ReadingFormat | 'all';
  offline: boolean;
  sort: 'default' | 'title' | 'recent' | 'progress';
  category: string;
  grouping: 'all' | 'series' | 'individual' | 'files';
  showVolumeWorks: boolean;
};
export const defaultLibraryFilters: LibraryFilters = { location: 'all', format: 'all', offline: false, sort: 'default', category: '', grouping: 'all', showVolumeWorks: false };

export type LibraryEntry = {
  key: string;
  title: string;
  format: string;
  detail?: string;
  category?: string;
  local?: LocalBook;
  book?: Book;
  offline: boolean;
  linked: boolean;
  checkpoint: Checkpoint;
  cover?: string;
};

const filenameTitle = (name: string) => name.replace(/\.[^.]+$/, '');
const matchName = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const searchName = (value: string) => matchName(value).normalize('NFD').replace(/\p{Diacritic}/gu, '');

export function hasCloudLink(copy: LocalBook | undefined, book: Book | undefined) {
  return !!book && copy?.cloud?.id === book.id && copy.cloud.userId === book.user_id;
}

function fingerprint(title: string, format: string, bytes: number) {
  const normalized = matchName(title);
  const type = getReadingFormat(format);
  return normalized && type && Number.isSafeInteger(bytes) && bytes > 0 ? JSON.stringify([normalized, type, bytes]) : '';
}

export function libraryCopies(local: LocalBook[], cloud: Book[], userId: string | undefined, matchLegacy = true) {
  const remote = new Map(cloud.map((book) => [book.id, book]));
  const byRemote = new Map<string, LocalBook>();
  const paired = new Set<LocalBook>();
  for (const copy of local) {
    const binding = copy.cloud;
    if (binding && binding.userId === userId && remote.has(binding.id) && !byRemote.has(binding.id)) {
      byRemote.set(binding.id, copy);
      paired.add(copy);
    }
  }

  function group<T>(items: T[], keyFor: (item: T) => string) {
    const keys = new Map<string, T[]>();
    for (const item of items) {
      const key = keyFor(item);
      if (!key) continue;
      const same = keys.get(key);
      if (same) same.push(item);
      else keys.set(key, [item]);
    }
    return keys;
  }

  if (matchLegacy) {
    const locals = group(local, (copy) => fingerprint(filenameTitle(copy.name), copy.format, copy.size));
    const remotes = group(cloud, (book) => fingerprint(book.title, book.file_type, book.file_size));
    for (const [key, remoteMatches] of remotes) {
      const localMatches = locals.get(key);
      if (remoteMatches.length !== 1 || localMatches?.length !== 1) continue;
      const [book] = remoteMatches;
      const [copy] = localMatches;
      if (copy.cloud || copy.copyRemoved || paired.has(copy) || byRemote.has(book.id)) continue;
      byRemote.set(book.id, copy);
      paired.add(copy);
    }
  }

  return [
    ...cloud.map((book) => ({ book, local: byRemote.get(book.id) })),
    ...local.filter((copy) => !paired.has(copy)).map((copy) => ({ local: copy, book: undefined })),
  ];
}

export function latestCheckpoint(...positions: (Checkpoint | undefined)[]): Checkpoint {
  let latest: Checkpoint | undefined;
  for (const position of positions) {
    if (!position) continue;
    const age = (position.lastReadAt ?? 0) - (latest?.lastReadAt ?? 0);
    if (!latest || age > 0 || (age === 0 && !position.lastReadAt && position.percent > latest.percent)) latest = position;
  }
  return latest ?? { percent: 0 };
}

export function hasReadingPosition(checkpoint: Checkpoint | undefined): checkpoint is Checkpoint {
  return !!checkpoint && (checkpoint.percent > 0 || !!checkpoint.lastReadAt || !!checkpoint.page || checkpoint.epubWord !== undefined);
}

export function readingStatus(checkpoint: Checkpoint): Exclude<ReadingFilter, 'all'> {
  if (checkpoint.percent >= 100) return 'completed';
  return hasReadingPosition(checkpoint) ? 'reading' : 'unstarted';
}

export function filterLibrary<T extends LibraryEntry>(entries: T[], query: string, reading: ReadingFilter, filters: LibraryFilters,
  extra?: (entry: T) => (string | undefined)[]) {
  const words = (value: string) => searchName(value).replace(/[^\p{L}\p{N}]+/gu, ' ');
  const terms = words(query).split(' ').filter(Boolean);
  const result = entries.filter((entry) => {
    if (reading !== 'all' && readingStatus(entry.checkpoint) !== reading) return false;
    if (filters.location === 'local' && !entry.offline) return false;
    if (filters.location === 'cloud' && !entry.book) return false;
    if (filters.location === 'both' && (!entry.offline || !entry.book)) return false;
    if (filters.offline && !entry.offline) return false;
    if (filters.format !== 'all' && getReadingFormat(entry.format) !== filters.format) return false;
    if (filters.category && entry.category !== filters.category) return false;
    const haystack = words([entry.title, entry.detail, entry.format, entry.category,
      entry.local?.name, entry.local?.author, entry.book?.title, entry.book?.author, ...(extra?.(entry) ?? [])].filter(Boolean).join(' '));
    const hayNumbers = /\d/.test(query) ? new Set(haystack.match(/\b\d+\b/g)?.map(Number)) : undefined;
    return terms.every((term) => /^\d+$/.test(term) ? hayNumbers?.has(Number(term)) : haystack.includes(term));
  });
  const byTitle = (a: LibraryEntry, b: LibraryEntry) => compareChapterTitles(a.title, b.title) || a.key.localeCompare(b.key);
  return result.sort((a, b) => {
    if (filters.sort === 'title') return byTitle(a, b);
    if (filters.sort === 'recent') return (b.checkpoint.lastReadAt ?? 0) - (a.checkpoint.lastReadAt ?? 0) || byTitle(a, b);
    if (filters.sort === 'progress') return b.checkpoint.percent - a.checkpoint.percent || byTitle(a, b);
    return (a.category ?? '').localeCompare(b.category ?? '') || byTitle(a, b);
  });
}
