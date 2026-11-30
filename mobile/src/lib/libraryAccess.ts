import { getCloudShelfBook, readCloudCatalog } from './cloudShelf';
import { libraryCopies } from './libraryEntries';
import { getLocalFile, readRememberedLocalFiles } from './local';
import { getShelfUserId } from './supabase';

export async function resolveLibraryReading(id: string, uri?: string, offlineOnly = false, cloudOnly = false, exact = false) {
  const userId = offlineOnly ? undefined : await getShelfUserId();
  const local = await readRememberedLocalFiles(userId);
  const picked = uri ? local.find((copy) => copy.uri === uri || copy.sourceUri === uri) : undefined;
  const catalog = userId ? await readCloudCatalog(userId) : undefined;
  const cloud = catalog?.books ?? [];
  const entries = libraryCopies(local, cloud, userId, !exact);
  const remoteId = id === 'local' ? undefined : id;
  const paired = remoteId ? entries.find((entry) => entry.book?.id === remoteId) : entries.find((entry) => entry.local === picked);
  let remote = paired?.book;
  let localBook = cloudOnly ? undefined : paired?.local ?? (remoteId ? undefined : picked);
  if (!userId && !cloudOnly) localBook = picked;

  if (remoteId && userId && !remote) {
    const associated = local.find((copy) => copy.cloud?.id === remoteId && copy.cloud.userId === userId);
    const preferred = cloudOnly ? undefined : associated ?? picked;
    if (preferred && getLocalFile(preferred)) localBook = preferred;
    else {
      remote = await getCloudShelfBook(userId, remoteId);
      localBook = cloudOnly ? undefined : associated;
    }
  }

  const pairedCopies = new Set(entries.filter((entry) => entry.book).map((entry) => entry.local));
  return { local: local.filter((copy) => !copy.copyRemoved || pairedCopies.has(copy)),
    localBook, book: remote, userId, cloudCheckpoint: remote ? catalog?.progress[remote.id] : undefined };
}
