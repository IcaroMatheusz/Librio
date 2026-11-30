import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { getBookUrl, getBooks, saveBookProgress } from './library';
import { acknowledgeCloudProgress, boundPercent, cloudProgressKey, readCheckpoint, readCheckpoints, type Checkpoint } from './readingHistory';
import { requireSupabase } from './supabase';
import { getReadingFormat, type Book } from './types';

type Catalog = { books: Book[]; progress: Record<string, Checkpoint> };
export type ShelfVolume = {
  id: string; title: string; author: string; created_at?: string;
  chapters: { book_id: string; chapter_number: number; title: string }[];
};
const emptyCatalog: Catalog = { books: [], progress: {} };
const catalogKey = (userId: string) => `librio:cloud-catalog:v1:${userId}`;
const syncKey = (userId: string) => `librio:sync-progress:v1:${userId}`;
const volumeKey = (userId: string, volume: string) => `librio:volume-order:v1:${userId}:${volume}`;
const volumesKey = (userId: string) => `librio:volume-catalog:v1:${userId}`;
const removedVolumeKey = (userId: string) => 'librio:removed-volume:v1:' + userId;
const removedVolumes = new Map<string, Set<string>>();
const downloads = new Map<string, Promise<File>>();
const positionWrites = new Map<string, Promise<void>>();

export async function readCloudCatalog(userId: string) {
  try {
    const data = JSON.parse(await AsyncStorage.getItem(catalogKey(userId)) ?? 'null') as Catalog | null;
    return data && Array.isArray(data.books) && data.progress ? { ...data, books: data.books.filter((book) => book.user_id === userId) } : emptyCatalog;
  } catch { return emptyCatalog; }
}

export async function readSyncPreference(userId: string) {
  return await AsyncStorage.getItem(syncKey(userId)).catch(() => null) !== 'false';
}

export function saveSyncPreference(userId: string, value: boolean) {
  return AsyncStorage.setItem(syncKey(userId), String(value));
}

export async function refreshCloudCatalog(userId: string) {
  const books = await getBooks(userId);
  const progress: Catalog['progress'] = {};
  const client = requireSupabase();
  let progressFresh = true;
  try {
    for (let start = 0; start < books.length; start += 150) {
      const ids = books.slice(start, start + 150).map((book) => book.id);
      const { data, error } = await client.from('reading_progress').select('book_id,progress,last_read_at')
        .eq('user_id', userId).in('book_id', ids);
      if (error) throw error;
      for (const row of data ?? []) {
        const at = Date.parse(row.last_read_at ?? '');
        progress[row.book_id] = { percent: boundPercent(row.progress), lastReadAt: Number.isFinite(at) ? at : undefined };
      }
    }
  } catch {
    progressFresh = false;
    Object.assign(progress, (await readCloudCatalog(userId)).progress);
  }
  const catalog = { books, progress };
  await AsyncStorage.setItem(catalogKey(userId), JSON.stringify(catalog)).catch(() => {});
  return { ...catalog, progressFresh };
}

export async function getCloudShelfBook(userId: string, id: string) {
  const cached = (await readCloudCatalog(userId)).books.find((book) => book.id === id);
  if (cached) return cached;
  const { data, error } = await requireSupabase().from('books').select('*').eq('user_id', userId).eq('id', id).single();
  if (error) throw error;
  return data as Book;
}

function downloadTarget(book: Book) {
  const format = getReadingFormat(book.file_type);
  if (!format || !/^[\w-]+$/.test(book.id) || !/^[\w-]+$/.test(book.user_id)) throw new Error('Obra inválida para leitura.');
  return new File(Paths.cache, 'librio-reader-v2', book.user_id, `${book.id}.${format}`);
}

export function cachedCloudFile(book: Book) {
  try {
    const file = downloadTarget(book);
    if (file.exists && file.size > 0 && (!book.file_size || book.file_size === file.size)) return file;
    // The former reader keyed its cache by the globally unique books.id.
    const legacy = new File(Paths.cache, 'librio-reader-v2', `${book.id}.${getReadingFormat(book.file_type)}`);
    return legacy.exists && legacy.size > 0 && book.file_size === legacy.size ? legacy : null;
  } catch { return null; }
}

export async function downloadCloudBook(book: Book) {
  const existing = cachedCloudFile(book);
  if (existing) return existing;
  const key = `${book.user_id}:${book.id}`;
  const pending = downloads.get(key);
  if (pending) return pending;
  const target = downloadTarget(book);
  const folder = new Directory(Paths.cache, 'librio-reader-v2', book.user_id);
  folder.create({ idempotent: true, intermediates: true });
  const temp = new File(folder, `${book.id}.part`);
  const operation = (async () => {
    try {
      const url = await getBookUrl(book);
      if (!url) throw new Error('Arquivo indisponível.');
      await File.downloadFileAsync(url, temp, { idempotent: true });
      if (!temp.size || (book.file_size > 0 && temp.size !== book.file_size)) throw new Error('Download incompleto.');
      await temp.move(target, { overwrite: true });
      return target;
    } finally {
      downloads.delete(key);
      if (temp.exists && temp.uri !== target.uri) temp.delete();
    }
  })();
  downloads.set(key, operation);
  return operation;
}

export async function cloudVolumeOrder(userId: string, volume: string) {
  try {
    if ((await readRemovedVolumes(userId)).has(volume)) return [];
    const { data, error } = await requireSupabase().from('volume_chapters').select('book_id').eq('volume_id', volume).order('chapter_number');
    if (error) throw error;
    const order = (data ?? []).map((chapter) => chapter.book_id as string);
    await saveVolumeOrder(userId, volume, order).catch(() => {});
    return order;
  } catch {
    return cachedVolumeOrder(userId, volume);
  }
}

export function saveVolumeOrder(userId: string, volume: string, order: string[]) {
  return AsyncStorage.setItem(volumeKey(userId, volume), JSON.stringify(order));
}

async function readRemovedVolumes(userId: string) {
  const remembered = removedVolumes.get(userId);
  if (remembered) return remembered;
  const saved = await AsyncStorage.getItem(removedVolumeKey(userId)).then((raw) => JSON.parse(raw ?? '[]')).catch(() => []);
  if (!removedVolumes.has(userId)) removedVolumes.set(userId, new Set(Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []));
  return removedVolumes.get(userId)!;
}

export async function deleteCloudVolume(userId: string, volume: string) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (user?.id !== userId) throw new Error('Entre na sua conta para excluir este volume.');
  const removed = await readRemovedVolumes(userId);
  if (removed.has(volume)) return;
  // A single parent-row operation keeps storage and individual book data outside this action.
  const { data, error } = await client.from('book_volumes').delete()
    .eq('id', volume).eq('user_id', userId).select('id').maybeSingle();
  if (error) throw new Error('O volume continua na sua conta. Confira a conexão e tente novamente.');
  if (data?.id !== volume) throw new Error('O volume não está disponível para exclusão nesta conta.');
  removed.add(volume);
  await AsyncStorage.setItem(removedVolumeKey(userId), JSON.stringify([...removed])).catch(() => {});
}

export async function saveVolumeCatalog(userId: string, volumes: ShelfVolume[]) {
  await AsyncStorage.multiSet([[volumesKey(userId), JSON.stringify(volumes)],
    ...volumes.map((volume): [string, string] => [volumeKey(userId, volume.id), JSON.stringify(volume.chapters.map((chapter) => chapter.book_id))])]);
}

export async function readVolumeCatalog(userId: string): Promise<ShelfVolume[]> {
  try {
    const saved: unknown = JSON.parse(await AsyncStorage.getItem(volumesKey(userId)) ?? '[]');
    const removed = await readRemovedVolumes(userId);
    return Array.isArray(saved) ? saved.filter((volume) => !removed.has(volume.id)) : [];
  } catch { return []; }
}

export async function refreshVolumeCatalog(userId: string) {
  const client = requireSupabase();
  const { data, error } = await client.from('book_volumes').select('id,title,author,created_at')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  const volumes: ShelfVolume[] = (data ?? []).map((volume) => ({ ...volume, chapters: [] }));
  const byId = new Map(volumes.map((volume) => [volume.id, volume]));
  for (let offset = 0; offset < volumes.length; offset += 100) {
    const { data: chapters, error: failure } = await client.from('volume_chapters')
      .select('volume_id,book_id,chapter_number,title')
      .in('volume_id', volumes.slice(offset, offset + 100).map(({ id }) => id)).order('chapter_number');
    if (failure) throw failure;
    for (const chapter of chapters ?? []) byId.get(chapter.volume_id)?.chapters.push(chapter);
  }
  const removed = await readRemovedVolumes(userId);
  const visible = volumes.filter(({ id }) => !removed.has(id));
  await saveVolumeCatalog(userId, visible);
  return visible.filter(({ id }) => !removed.has(id));
}

export async function cachedVolumeOrder(userId: string, volume: string) {
  try {
    if ((await readRemovedVolumes(userId)).has(volume)) return [];
    const existing: unknown = JSON.parse(await AsyncStorage.getItem(volumeKey(userId, volume)) ?? '[]');
    return Array.isArray(existing) ? existing.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; }
}

export function flushCloudPosition(book: Book, checkpoint: Checkpoint, server?: Checkpoint) {
  const key = cloudProgressKey(book.id);
  const operation = (positionWrites.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
    if (!checkpoint.pendingCloud || !checkpoint.lastReadAt || !await readSyncPreference(book.user_id)) return;
    const current = await readCheckpoint(key);
    if (!current.pendingCloud || current.lastReadAt !== checkpoint.lastReadAt || current.percent !== checkpoint.percent) return;
    if ((server?.lastReadAt ?? 0) <= checkpoint.lastReadAt) {
      await saveBookProgress(book.id, checkpoint.percent, checkpoint.lastReadAt, book.user_id);
    }
    await acknowledgeCloudProgress(key, checkpoint);
  });
  positionWrites.set(key, operation);
  const clear = () => { if (positionWrites.get(key) === operation) positionWrites.delete(key); };
  void operation.then(clear, clear);
  return operation;
}

export async function retryCloudProgress(catalog: Catalog) {
  const keys = await readCheckpoints(catalog.books.map((book) => cloudProgressKey(book.id)));
  for (const book of catalog.books) {
    const current = keys[cloudProgressKey(book.id)];
    if (current?.pendingCloud) await flushCloudPosition(book, current, catalog.progress[book.id]).catch(() => {});
  }
}
