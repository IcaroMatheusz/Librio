import type { LibraryEntry } from './libraryEntries';
import type { Editorial, Organization } from './organization';

// Pure shelf model shared with the desktop app (no native modules here).
export type EditorialEntry = LibraryEntry & { editorial: Editorial };

export function makeEditorialEntry(entry: LibraryEntry, organization: Organization): EditorialEntry {
  const inherited = entry.local?.metadata;
  const fields = organization.edits[entry.key];
  const editorial = { ...inherited, ...fields };
  const title = fields?.title || entry.local?.title || inherited?.title || entry.title;
  const author = fields?.author ?? (entry.local?.author || inherited?.author || entry.detail);
  const category = fields?.category ?? entry.category;
  return { ...entry, title, detail: author, category, cover: editorial.cover || entry.cover,
    editorial: { ...editorial, title, author, category, description: editorial.description || entry.book?.description || undefined } };
}

export function editionLookup<T extends LibraryEntry>(entries: T[]) {
  const byId = new Map<string, T>();
  for (const entry of entries) {
    byId.set(entry.key, entry);
    if (entry.book && entry.linked) byId.set('cloud:' + entry.book.id, entry);
  }
  return byId;
}
