import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { nativeMedia } from './nativeMedia';
import { getReadingFormat, type Book, type LocalBook } from './types';
import { adjacentChapters, compareChapterTitles } from './chapterNavigation';
import { extractEditorial } from './editorialMetadata';
import { newLibraryId, workId } from './organization';

const INDEX_KEY = 'librio:local-library:v2';
const PROGRESS_PREFIX = 'librio:reader-progress:';
const libraryFolder = () => new Directory(Paths.document, 'librio-local-files');
const coversFolder = () => new Directory(Paths.document, 'librio-local-covers');
let pendingWrite = Promise.resolve();
const editorialRevision = 2;
const editorialJobs = new Map<string, Promise<boolean>>();

export const localTitle = (name: string) => name.replace(/\.[^.]+$/, '');
export const localCategory = (book: LocalBook) => book.category ?? folderDetails(book.sourceUri ?? book.uri)?.category ?? localTitle(book.name);
export const localFolder = (book: LocalBook) => book.folder ?? folderDetails(book.sourceUri ?? book.uri)?.folder;
export const localProgressKey = (book: LocalBook) => PROGRESS_PREFIX + (book.sourceUri ?? book.uri);

function documentKey(uri: string) {
  const tree = uri.indexOf('/tree/');
  const document = uri.indexOf('/document/', tree + 6);
  return tree > 0 && document > tree ? uri.slice(0, tree) + uri.slice(document) : uri;
}

function folderDetails(uri: string) {
  const match = uri.match(/^content:\/\/[^/]+\/tree\/([^/]+)\/document\/(.+)$/);
  if (!match) return undefined;
  try {
    const root = decodeURIComponent(match[1]);
    const parent = decodeURIComponent(match[2]).split('/').slice(0, -1).join('/');
    const folder = { uri: uri.slice(0, uri.indexOf('/document/')), name: root.split(/[:/]/).pop() || root };
    return { folder, category: parent.split(/[:/]/).pop() || folder.name };
  } catch { return undefined; }
}

async function readIndex(): Promise<LocalBook[]> {
  const saved = await AsyncStorage.getItem(INDEX_KEY);
  let content = saved ?? '[]';
  if (saved === null && Platform.OS !== 'web') {
    const legacy = new File(Paths.document, 'librio-local', 'index.json');
    content = legacy.exists ? await legacy.text() : '[]';
  }
  let data: unknown;
  try { data = JSON.parse(content); } catch { return []; }
  if (!Array.isArray(data)) return [];
  return data.filter((item): item is LocalBook =>
    item && typeof item.uri === 'string' && typeof item.name === 'string' && typeof item.format === 'string' && !!getReadingFormat(item.format)
  );
}

function updateIndex<T>(action: (books: LocalBook[]) => Promise<T> | T) {
  const operation = pendingWrite.then(async () => {
    const books = await readIndex();
    const result = await action(books);
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(books));
    return result;
  });
  pendingWrite = operation.then(() => undefined, () => undefined);
  return operation;
}

export async function readRememberedLocalFiles(userId?: string) {
  return (await readIndex()).filter((book) => !book.removed && (!book.cloud?.downloaded || book.cloud.userId === userId));
}

export function localChapters(books: LocalBook[], current: LocalBook) {
  function group(book: LocalBook) {
    const folder = localFolder(book);
    const path = book.sourceUri?.split('/document/')[1];
    let parent = '';
    if (folder && path) {
      try { parent = decodeURIComponent(path).split('/').slice(0, -1).join('/'); }
      catch { parent = path; }
    }
    return JSON.stringify([localCategory(book), folder?.uri, parent]);
  }
  if (!localCategory(current)) return adjacentChapters([current], current);
  const key = group(current);
  const chapters = books.filter((book) => !book.removed && group(book) === key)
    .sort((left, right) => compareChapterTitles(left.name, right.name) || left.uri.localeCompare(right.uri));
  return adjacentChapters(chapters, current);
}

export async function findLocalBook(uri: string) {
  return (await readRememberedLocalFiles()).find((book) => book.uri === uri || book.sourceUri === uri);
}

function privateFile(directory: Directory, name: string) {
  if (!name || name === '.' || name === '..' || /[/\\]/.test(name)) return null;
  const file = new File(directory, name);
  return file.exists && file.size > 0 ? file : null;
}

export function getLocalFile(book: LocalBook) {
  if (book.copyRemoved || !book.uri.startsWith('file://') || !book.uri.includes('/librio-local-files/')) return null;
  try { return privateFile(libraryFolder(), decodeURIComponent(book.uri.split('/').pop() ?? '')); }
  catch { return null; }
}

export async function refreshLocalEditorial(book: LocalBook) {
  if (book.metadataRevision === editorialRevision) return false;
  const existing = editorialJobs.get(book.uri);
  if (existing) return existing;
  const file = getLocalFile(book);
  if (!file) return false;
  const job = extractEditorial(file, book.format).then((metadata) => updateIndex((books) => {
    const saved = books.find((item) => item.uri === book.uri && !item.removed);
    if (!saved || saved.metadataRevision === editorialRevision) return false;
    saved.metadata = { ...saved.metadata, ...Object.fromEntries(Object.entries(metadata).filter(([, value]) => value !== undefined)) };
    saved.metadataRevision = editorialRevision;
    return true;
  }));
  editorialJobs.set(book.uri, job);
  try { return await job; }
  finally { editorialJobs.delete(book.uri); }
}

export function getCustomCover(book: LocalBook) {
  return book.customCover ? privateFile(coversFolder(), book.customCover)?.uri : undefined;
}

export function getOfflineCover(book: LocalBook) {
  return book.offlineCover ? privateFile(coversFolder(), book.offlineCover)?.uri : undefined;
}

export async function saveOfflineCover(copy: LocalBook, url: string) {
  const folder = coversFolder();
  folder.create({ idempotent: true, intermediates: true });
  const target = new File(folder, `offline-${Date.now()}-${Math.random().toString(36).slice(2)}.img`);
  await File.downloadFileAsync(url, target);
  if (!target.size) return;
  await updateIndex((books) => {
    const current = books.find((book) => book.uri === copy.uri && book.cloud?.userId === copy.cloud?.userId && !book.removed);
    if (current) current.offlineCover = target.name;
  });
  return target.uri;
}

export function changeLocalCategory(uri: string, value: string) {
  const name = validCategory(value);
  return updateIndex((books) => {
    const book = books.find((item) => item.uri === uri && !item.removed);
    if (book) book.category = name;
  });
}

export function renameLocalCategory(category: string, value: string, userId?: string) {
  const name = validCategory(value);
  return updateIndex((books) => {
    for (const book of books) if ((!book.cloud?.downloaded || book.cloud.userId === userId) && localCategory(book) === category) book.category = name;
  });
}

function validCategory(value: string) {
  const category = value.trim();
  if (!category || category.length > 100) throw new Error('Informe um nome de categoria com até 100 caracteres.');
  return category;
}

export function removeLocalSelection(selection: { uri: string } | { folder: string } | { category: string }, userId?: string) {
  return updateIndex((books) => {
    for (const book of books) {
      if (book.cloud?.downloaded && book.cloud.userId !== userId) continue;
      if ('uri' in selection ? book.uri === selection.uri
        : 'folder' in selection ? localFolder(book)?.uri === selection.folder
        : localCategory(book) === selection.category) book.removed = true;
    }
  });
}

export function updateLocalInfo(uri: string, title: string, author: string) {
  const name = title.trim();
  if (!name || name.length > 200 || author.trim().length > 160) throw new Error('Confira o título e o nome do autor.');
  return updateIndex((books) => {
    const book = books.find((item) => item.uri === uri && !item.removed);
    if (!book) throw new Error('A obra não está na estante.');
    book.title = name;
    book.author = author.trim();
  });
}

export function linkLocalCopy(copy: LocalBook, book: Book) {
  return updateIndex((books) => {
    const entry = books.find((item) => localProgressKey(item) === localProgressKey(copy) && !item.removed);
    if (!entry) throw new Error('A cópia local não está na estante.');
    entry.cloud = { id: book.id, userId: book.user_id, downloaded: entry.cloud?.downloaded };
  });
}

export async function removeManagedLocalCopy(copy: LocalBook, book: Book) {
  const file = await updateIndex((books) => {
    const entry = books.find((item) => localProgressKey(item) === localProgressKey(copy) && !item.removed);
    if (!entry) return null;
    const managed = getLocalFile(entry);
    entry.cloud = { id: book.id, userId: book.user_id, downloaded: entry.cloud?.downloaded };
    entry.copyRemoved = true;
    return managed;
  });
  try { if (file?.exists) file.delete(); }
  catch (error) {
    await updateIndex((books) => {
      const entry = books.find((item) => item.uri === file?.uri);
      if (entry && file?.exists) entry.copyRemoved = false;
    });
    throw error;
  }
}

export async function retireLocalWork(copy: LocalBook) {
  const save = await updateIndex((books) => {
    const entry = books.find((book) => localProgressKey(book) === localProgressKey(copy) && !book.removed);
    if (!entry) return null;
    const file = getLocalFile(entry);
    entry.removed = true;
    return { file, uri: entry.uri };
  });
  try { if (save?.file?.exists) save.file.delete(); }
  catch (error) {
    await updateIndex((books) => {
      const entry = books.find((book) => book.uri === save?.uri);
      if (entry && save?.file?.exists) entry.removed = false;
    });
    throw error;
  }
}

export async function changeLocalCover(uri: string) {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true,
  });
  if (picked.canceled) return;
  const asset = picked.assets[0];
  const extension = asset.name.split('.').pop()?.toLowerCase();
  if (!extension || !['jpg', 'jpeg', 'png', 'webp'].includes(extension)) throw new Error('Escolha uma imagem JPG, PNG ou WEBP.');
  return updateIndex(async (books) => {
    const book = books.find((item) => item.uri === uri && !item.removed);
    if (!book) return;
    const folder = coversFolder();
    folder.create({ idempotent: true, intermediates: true });
    const target = new File(folder, `${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`);
    await new File(asset.uri).copy(target);
    book.customCover = target.name;
  });
}

export function restoreLocalCover(uri: string) {
  return updateIndex((books) => {
    const book = books.find((item) => item.uri === uri && !item.removed);
    if (book) delete book.customCover;
  });
}

const mimeFormats: Partial<Record<string, LocalBook['format']>> = {
  'application/pdf': 'pdf', 'application/epub+zip': 'epub',
  'application/vnd.comicbook+zip': 'cbz', 'application/x-cbz': 'cbz',
  'application/vnd.comicbook-rar': 'cbr', 'application/x-cbr': 'cbr',
};
type Source = {
  file: File; name: string; size?: number; mimeType?: string; lastModified?: number;
  sourceUri?: string; category?: string; folder?: LocalBook['folder'];
  cloud?: LocalBook['cloud']; title?: string; author?: string;
};
type ImportResult = { imported: number; skipped: number; duplicates: number; unavailable: number };
type ImportProgress = { phase: 'scan' | 'copy'; processed: number; total?: number };
type ImportOptions = { signal?: AbortSignal; onProgress?: (progress: ImportProgress) => void };
type BatchResult = ImportResult & { identities?: string[]; cancelled?: boolean };

async function importSources(sources: Source[], unavailable = 0, inspect = false): Promise<BatchResult> {
  const created: File[] = [];
  const replaced: File[] = [];
  const identities: string[] = [];
  let result: BatchResult;
  try {
    result = await updateIndex(async (books) => {
      const destination = libraryFolder();
      destination.create({ intermediates: true, idempotent: true });
      let imported = 0;
      let skipped = 0;
      let duplicates = 0;
      for (const source of sources) {
        const mime = source.mimeType?.split(';')[0].trim().toLowerCase();
        const format = getReadingFormat(source.name.match(/\.([^.]+)$/)?.[1]) ?? (mime && Object.prototype.hasOwnProperty.call(mimeFormats, mime) ? mimeFormats[mime] : undefined);
        if (!format) { skipped += 1; continue; }
        const key = source.sourceUri && documentKey(source.sourceUri);
        const existing = key ? books.findIndex((book) => documentKey(book.sourceUri ?? book.uri) === key) : -1;
        const previous = existing >= 0 ? books[existing] : undefined;
        if (previous && getLocalFile(previous) && (!source.size || source.size === previous.size)) {
          if (previous.removed) {
            previous.removed = false;
            identities.push(workId(previous));
            imported += 1;
          }
          else duplicates += 1;
          previous.folder ??= source.folder;
          if (!previous.category && source.category) previous.category = source.category;
          continue;
        }

        const target = new File(destination, `${Date.now()}-${Math.random().toString(36).slice(2)}.${format}`);
        try {
          if (source.file.uri.startsWith('content://') && nativeMedia?.copyDocument) {
            await nativeMedia.copyDocument(source.file.uri, target.uri);
          } else {
            await source.file.copy(target);
          }
          if (target.size <= 0 || (source.size && target.size !== source.size)) throw new Error('Cópia incompleta');
          const book: LocalBook = {
            ...previous, uri: target.uri, name: source.name, format, size: target.size, removed: false, copyRemoved: false,
            sourceUri: previous?.sourceUri ?? previous?.uri ?? source.sourceUri,
            mimeType: source.mimeType ?? previous?.mimeType, lastModified: source.lastModified ?? previous?.lastModified,
            category: previous ? localCategory(previous) : source.category,
            folder: (previous && localFolder(previous)) || source.folder,
            cloud: source.cloud ?? previous?.cloud,
            title: previous?.title ?? source.title, author: previous?.author ?? source.author,
          };
          if (!previous && !source.cloud) book.catalogId = newLibraryId();
          if (inspect && book.metadataRevision !== editorialRevision) {
            const metadata = await extractEditorial(target, format);
            book.metadata = { ...book.metadata, ...Object.fromEntries(Object.entries(metadata).filter(([, value]) => value !== undefined)) };
            book.metadataRevision = editorialRevision;
          }
          if (previous) {
            const oldFile = getLocalFile(previous);
            if (oldFile) replaced.push(oldFile);
            books[existing] = book;
          } else books.push(book);
          created.push(target);
          identities.push(workId(book));
          imported += 1;
        } catch {
          unavailable += 1;
          if (target.exists) target.delete();
        }
      }
      return { imported, skipped, duplicates, unavailable };
    });
  } catch (error) {
    for (const file of created) if (file.exists) file.delete();
    throw error;
  }
  for (const file of replaced) {
    try { if (file.exists) file.delete(); } catch { /* The replacement has already been committed. */ }
  }
  return inspect ? { ...result, identities } : result;
}

async function importBatches(sources: Source[], unavailable: number, options?: ImportOptions): Promise<BatchResult> {
  if (!options) return importSources(sources, unavailable);
  const result = { imported: 0, skipped: 0, duplicates: 0, unavailable, identities: [] as string[], cancelled: false };
  options.onProgress?.({ phase: 'copy', processed: 0, total: sources.length });
  for (let index = 0; index < sources.length && !options.signal?.aborted; index += 8) {
    const batch = sources.slice(index, index + 8);
    const saved = await importSources(batch, 0, true);
    result.imported += saved.imported;
    result.skipped += saved.skipped;
    result.duplicates += saved.duplicates;
    result.unavailable += saved.unavailable;
    result.identities.push(...(saved.identities ?? []));
    options.onProgress?.({ phase: 'copy', processed: index + batch.length, total: sources.length });
  }
  result.cancelled = options.signal?.aborted === true;
  return result;
}

export async function importLocalFolder(options?: ImportOptions) {
  if (Platform.OS !== 'android') return null;
  const selection = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!selection.granted) return null;

  const selected = new Directory(selection.directoryUri);
  const root = { uri: selected.uri, name: selected.name };
  const directories = [selected];
  const visited = new Set<string>();
  const sources: Source[] = [];
  let unavailable = 0;
  for (const directory of directories) {
    if (options?.signal?.aborted) break;
    if (visited.has(directory.uri)) continue;
    visited.add(directory.uri);
    try {
      for (const item of directory.list()) {
        if (item instanceof Directory) directories.push(item);
        else if (getReadingFormat(item.name.split('.').pop())) {
          sources.push({ file: item, name: item.name, size: item.size || undefined, sourceUri: item.uri, category: directory.name, folder: root });
        }
      }
    } catch {
      unavailable += 1;
    }
    options?.onProgress?.({ phase: 'scan', processed: sources.length });
    if (options && visited.size % 16 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return importBatches(sources, unavailable, options);
}

export async function importLocalFiles(options?: ImportOptions) {
  const android = Platform.OS === 'android';
  const selected = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: !android, type: '*/*' });
  if (selected.canceled) return null;
  return importBatches(selected.assets.map((asset) => ({
    file: new File(asset.uri), name: asset.name, size: asset.size, mimeType: asset.mimeType,
    sourceUri: android ? asset.uri : undefined, category: '', lastModified: asset.lastModified,
  })), 0, options);
}

export async function storeOfflineCloudCopy(book: Book, file: File, existing?: LocalBook) {
  const sourceUri = existing ? existing.sourceUri ?? existing.uri : `librio-cloud:${book.user_id}:${book.id}`;
  const format = getReadingFormat(book.file_type);
  if (!format) throw new Error('Formato incompatível com leitura offline.');
  const saved = await importSources([{
    file, sourceUri, name: existing?.name ?? `${book.title}.${format}`, size: file.size,
    cloud: { id: book.id, userId: book.user_id, downloaded: true },
    author: book.author, category: '',
  }]);
  if (saved.unavailable || saved.skipped) throw new Error('A cópia não foi salva. Confira o espaço livre do aparelho.');
  return (await readRememberedLocalFiles(book.user_id)).find((copy) => copy.sourceUri === sourceUri);
}

export async function reconnectLocalBook(book: LocalBook) {
  const selection = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (selection.canceled) return false;
  const asset = selection.assets[0];
  if (asset.name.normalize('NFC').toLowerCase() !== book.name.normalize('NFC').toLowerCase()) {
    throw new Error(`Selecione o arquivo “${book.name}” para recuperar esta leitura.`);
  }
  const { unavailable } = await importSources([
    { file: new File(asset.uri), name: asset.name, sourceUri: book.sourceUri ?? book.uri },
  ]);
  if (unavailable) throw new Error('A cópia falhou. Confira se o arquivo está disponível e se há espaço no aparelho.');
  return true;
}
