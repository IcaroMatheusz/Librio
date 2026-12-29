import { getCloudShelfBook, readCloudCatalog } from './cloudShelf';
import { hasCloudLink, libraryCopies } from './libraryEntries';
import { getLocalFile, readRememberedLocalFiles } from './local';
import { workId } from './organization';
import { getShelfUserId } from './supabase';

export type ReaderTarget = {
  id: string; localKey?: string; uri?: string; volume?: string; offline?: string;
  remote?: string; context?: string; contextId?: string;
  /** Trecho das anotações a mostrar ao abrir. */
  mark?: string;
};

function matchesLegacyUri(stored: string | undefined, requested: string) {
  if (!stored) return false;
  if (stored === requested) return true;
  // Expo Router may decode the percent escapes inside a legacy SAF URI.
  try { return decodeURIComponent(stored) === requested; }
  catch { return false; }
}

export async function resolveLibraryReading({ id, localKey, uri, offline, remote }: ReaderTarget) {
  const cloudOnly = remote === '1';
  const userId = offline === '1' ? undefined : await getShelfUserId();
  const local = await readRememberedLocalFiles(userId);
  const matches = id !== 'local' || cloudOnly ? [] : local.filter((copy) => localKey
    ? workId(copy) === localKey
    : !!uri && (matchesLegacyUri(copy.uri, uri) || matchesLegacyUri(copy.sourceUri, uri)));
  const picked = matches.length === 1 ? matches[0] : undefined;
  const catalog = userId ? await readCloudCatalog(userId) : undefined;
  const cloud = catalog?.books ?? [];
  const entries = libraryCopies(local, cloud, userId, false);
  const remoteId = id === 'local' ? undefined : id;
  const paired = remoteId ? entries.find((entry) => entry.book?.id === remoteId)
    : picked ? entries.find((entry) => entry.local === picked) : undefined;
  let book = paired?.book;
  let localBook = cloudOnly ? undefined : paired?.local ?? (remoteId ? undefined : picked);

  if (userId && !book) {
    const binding = picked?.cloud;
    const requestedId = remoteId ?? (binding?.userId === userId ? binding.id : undefined);
    if (requestedId) {
      if (remoteId && !cloudOnly) localBook = local.find((copy) => copy.cloud?.id === requestedId && copy.cloud.userId === userId);
      if (!localBook || !getLocalFile(localBook)) book = await getCloudShelfBook(userId, requestedId);
    }
  }

  const pairedCopies = new Set(entries.filter(({ book, local }) => hasCloudLink(local, book)).map((entry) => entry.local));
  return { local: local.filter((copy) => !copy.copyRemoved || pairedCopies.has(copy)),
    localBook, book, userId, cloudCheckpoint: book ? catalog?.progress[book.id] : undefined };
}
