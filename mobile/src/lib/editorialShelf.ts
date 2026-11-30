import { readCloudCatalog, readSyncPreference } from './cloudShelf';
import { hasCloudLink, latestCheckpoint, libraryCopies, type LibraryEntry } from './libraryEntries';
import { getLocalFile, localCategory, localProgressKey, localTitle, readRememberedLocalFiles } from './local';
import { getLocalCover } from './localCovers';
import { readOrganization, workId, type Editorial, type Organization, type ReadingContext } from './organization';
import { cloudProgressKey, readCheckpoints, type Checkpoint } from './readingHistory';
import type { Book, LocalBook } from './types';

export type EditorialEntry = LibraryEntry & { editorial: Editorial };
export type ReaderTarget = { id: string; uri?: string; volume?: string; offline?: string; remote?: string; context?: string; contextId?: string };

export function makeEditorialEntry(entry: LibraryEntry, organization: Organization): EditorialEntry {
  const inherited = entry.local?.metadata;
  const fields = organization.edits[entry.key];
  const editorial = { ...inherited, ...fields };
  const title = fields?.title || entry.local?.title || inherited?.title || entry.title;
  const author = fields?.author || entry.local?.author || inherited?.author || entry.detail;
  const category = fields?.category ?? entry.category;
  return { ...entry, title, detail: author, category, cover: editorial.cover || entry.cover,
    editorial: { ...editorial, title, author, category, description: editorial.description || entry.book?.description || undefined } };
}

export function entryIdentity(local?: LocalBook, book?: Book) {
  return workId(local, book);
}

export function readingTarget(entry: Pick<LibraryEntry, 'book' | 'local'>, guest: boolean, context?: ReadingContext, volume?: string, remote = false): ReaderTarget {
  return { id: entry.book?.id ?? 'local', uri: remote ? undefined : entry.local?.sourceUri ?? entry.local?.uri,
    offline: guest ? '1' : undefined, remote: remote ? '1' : undefined,
    volume, context: context?.kind ?? 'independent', contextId: context?.id };
}

export function editionLookup<T extends LibraryEntry>(entries: T[]) {
  const byId = new Map<string, T>();
  for (const entry of entries) {
    byId.set(entry.key, entry);
    if (entry.book && entry.linked) byId.set('cloud:' + entry.book.id, entry);
  }
  return byId;
}

export function exactCopies(local: LocalBook[], cloud: Book[], userId?: string) {
  return libraryCopies(local, cloud, userId, false)
    .filter(({ book, local }) => book || !local?.copyRemoved);
}

export async function loadEditorialShelf(account?: string, artwork = true) {
  const [local, cloud, organization, sync] = await Promise.all([
    readRememberedLocalFiles(account), account ? readCloudCatalog(account) : undefined, readOrganization(account),
    account ? readSyncPreference(account) : false,
  ]);
  const pairs = exactCopies(local, cloud?.books ?? [], account);
  const keys = pairs.flatMap(({ local, book }) => [local && localProgressKey(local), book && cloudProgressKey(book.id)]
    .filter((key): key is string => !!key));
  const positions: Record<string, Checkpoint> = await readCheckpoints(keys).catch(() => ({}));
  const entries = pairs.map(({ local, book }) => makeEditorialEntry({
    key: entryIdentity(local, book), local, book, linked: hasCloudLink(local, book),
    offline: !!(local && getLocalFile(local)),
    title: local?.title ?? book?.title ?? localTitle(local?.name ?? ''),
    format: local?.format ?? book?.file_type ?? '', detail: local?.author || book?.author,
    category: local && localCategory(local), cover: artwork && local ? safelyReadCover(local) : undefined,
    checkpoint: latestCheckpoint(local && positions[localProgressKey(local)], book && positions[cloudProgressKey(book.id)],
      sync && book ? cloud?.progress[book.id] : undefined),
  }, organization));
  return { entries, organization };
}

function safelyReadCover(book: LocalBook) {
  try { return getLocalCover(book); } catch { return undefined; }
}
