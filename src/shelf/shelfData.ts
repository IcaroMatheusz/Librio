import AsyncStorage from "@react-native-async-storage/async-storage";
import { makeEditorialEntry, type EditorialEntry } from "@shared/editorialEntry";
import { hasCloudLink, latestCheckpoint, libraryCopies } from "@shared/libraryEntries";
import {
  readOrganization,
  workId,
  type Editorial,
  type Organization,
} from "@shared/organization";
import {
  acknowledgeCloudProgress,
  cloudProgressKey,
  readCheckpoints,
  readVolumeHistory,
  type Checkpoint,
} from "@shared/readingHistory";
import type { LocalBook as SharedLocalBook, ReadingFormat, ShelfVolume } from "@shared/types";

import type { LocalBook } from "../../shared/desktop";
import { listCachedBookKeys } from "../services/bookFileCache";
import { cacheKeyForBook, getBooks } from "../services/booksService";
import { getLocalBooks, isDesktopApp } from "../services/localBooksService";
import {
  getBookPositions,
  getLocalPositions,
  saveBookProgress,
  saveLocalBookProgress,
  type RemoteProgress,
} from "../services/progressService";
import {
  getVolumePositions,
  getVolumes,
  type RemoteVolumeProgress,
} from "../services/volumesService";
import type { Book } from "../types/database";

export type ShelfEntry = EditorialEntry & {
  /** Arquivo deste computador, com o id usado pelo Electron. */
  device?: LocalBook;
  cloud?: Book;
};

interface CloudCatalog {
  books: Book[];
  progress: Record<string, RemoteProgress>;
  localProgress: Record<string, RemoteProgress>;
  volumes: ShelfVolume[];
  volumeProgress: Record<string, RemoteVolumeProgress>;
}

export interface LocalMetadata {
  editorial: Editorial;
  coverChecked: boolean;
}

export interface ShelfData {
  entries: ShelfEntry[];
  organization: Organization;
  volumes: ShelfVolume[];
  volumeHistory: Record<string, number>;
  metadata: Record<string, LocalMetadata>;
  sync: boolean;
}

const emptyCatalog: CloudCatalog = {
  books: [],
  progress: {},
  localProgress: {},
  volumes: [],
  volumeProgress: {},
};

const METADATA_KEY = "librio:local-metadata:v1";
const catalogKey = (account: string) => `librio:cloud-catalog:v1:${account}`;
const linksKey = (account: string) => `librio:local-links:v1:${account}`;
const syncKey = (account: string) => `librio:sync-progress:v1:${account}`;
export const deviceProgressKey = (id: string) => `librio:reader-progress:device:${id}`;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const value: unknown = JSON.parse((await AsyncStorage.getItem(key)) ?? "null");
    return value && typeof value === "object" ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function readSync(account: string | undefined): Promise<boolean> {
  if (!account) return false;
  return (await AsyncStorage.getItem(syncKey(account)).catch(() => null)) !== "false";
}

export const saveSync = (account: string, enabled: boolean) =>
  AsyncStorage.setItem(syncKey(account), String(enabled));

export async function linkToCloud(account: string, localId: string, bookId: string) {
  const links = await readJson<Record<string, string>>(linksKey(account), {});
  await AsyncStorage.setItem(linksKey(account), JSON.stringify({ ...links, [localId]: bookId }));
}

export async function saveLocalMetadata(id: string, value: LocalMetadata | undefined) {
  const all = await readJson<Record<string, LocalMetadata>>(METADATA_KEY, {});
  if (value) all[id] = value;
  else delete all[id];
  await AsyncStorage.setItem(METADATA_KEY, JSON.stringify(all));
}

/** Atualiza a cópia do catálogo guardada para uso sem rede. */
export async function refreshCloud(account: string): Promise<void> {
  const previous = { ...emptyCatalog, ...(await readJson(catalogKey(account), emptyCatalog)) };
  const books = await getBooks();
  // Falhas parciais preservam a informação anterior em vez de zerar o progresso.
  const [progress, localProgress, volumes, volumeProgress] = await Promise.all([
    getBookPositions(account).catch(() => previous.progress),
    getLocalPositions(account).catch(() => previous.localProgress),
    getVolumes(account).catch(() => previous.volumes),
    getVolumePositions(account).catch(() => previous.volumeProgress),
  ]);
  await AsyncStorage.setItem(
    catalogKey(account),
    JSON.stringify({ books, progress, localProgress, volumes, volumeProgress } satisfies CloudCatalog),
  );
}

export async function forgetRemoteVolume(account: string, volumeId: string) {
  const catalog = { ...emptyCatalog, ...(await readJson(catalogKey(account), emptyCatalog)) };
  catalog.volumes = catalog.volumes.filter(({ id }) => id !== volumeId);
  await AsyncStorage.setItem(catalogKey(account), JSON.stringify(catalog));
}

function toShared(book: LocalBook, metadata: Editorial | undefined, link?: { id: string; userId: string }): SharedLocalBook {
  const fileTitle = book.title;
  return {
    uri: `device:${book.id}`,
    catalogId: book.id,
    metadata,
    name: `${fileTitle}.${book.file_type}`,
    size: book.file_size,
    format: book.file_type,
    // ComicInfo costuma trazer só o nome da história; o arquivo identifica a edição.
    title: book.file_type === "epub" && metadata?.title ? undefined : fileTitle,
    author: book.author === "Autor desconhecido" ? undefined : book.author,
    category: book.folder,
    cloud: link,
  };
}

/** Converte o progresso por volume das versões antigas em posição por capítulo. */
function volumeCheckpoints(
  volumes: ShelfVolume[],
  progress: Record<string, RemoteVolumeProgress>,
): Map<string, Checkpoint> {
  const result = new Map<string, Checkpoint>();
  for (const volume of volumes) {
    const saved = progress[volume.id];
    if (!saved) continue;
    for (const { book_id, chapter_number } of volume.chapters) {
      if (chapter_number > saved.chapterNumber) continue;
      const current = chapter_number === saved.chapterNumber;
      if (current && saved.percent === 0 && saved.chapterNumber === 1) continue;
      const checkpoint: Checkpoint = current
        ? {
            percent: saved.percent,
            lastReadAt: saved.lastReadAt,
            context: { kind: "volume", id: `remote-volume:${volume.id}` },
          }
        : { percent: 100 };
      result.set(book_id, latestCheckpoint(result.get(book_id), checkpoint));
    }
  }
  return result;
}

export async function loadShelf(account: string | undefined): Promise<ShelfData> {
  const [deviceBooks, catalog, organization, volumeHistory, metadata, links, sync, cached] =
    await Promise.all([
      isDesktopApp() ? getLocalBooks() : [],
      account ? readJson<CloudCatalog>(catalogKey(account), emptyCatalog) : emptyCatalog,
      readOrganization(account),
      readVolumeHistory(account),
      readJson<Record<string, LocalMetadata>>(METADATA_KEY, {}),
      account ? readJson<Record<string, string>>(linksKey(account), {}) : ({} as Record<string, string>),
      readSync(account),
      account ? listCachedBookKeys().catch(() => new Set<string>()) : new Set<string>(),
    ]);
  const books = catalog.books.filter((book) => book.user_id === account);
  const bookIds = new Set(books.map(({ id }) => id));
  const devices = new Map(deviceBooks.map((book) => [book.id, book]));
  const cloudBooks = new Map(books.map((book) => [book.id, book]));
  const shared = deviceBooks.map((book) => {
    const linked = links[book.id];
    return toShared(
      book,
      metadata[book.id]?.editorial,
      account && linked && bookIds.has(linked) ? { id: linked, userId: account } : undefined,
    );
  });

  const pairs = libraryCopies(shared, books, account, false);
  const checkpoints = await readCheckpoints(
    pairs.flatMap(({ local, book }) => [
      ...(local?.catalogId ? [deviceProgressKey(local.catalogId)] : []),
      ...(book ? [cloudProgressKey(book.id)] : []),
    ]),
  );
  const fromVolumes = volumeCheckpoints(catalog.volumes ?? [], catalog.volumeProgress ?? {});

  const entries = pairs.map(({ local, book }): ShelfEntry => {
    const device = local?.catalogId ? devices.get(local.catalogId) : undefined;
    const cloud = book && cloudBooks.get(book.id);
    const entry = makeEditorialEntry(
      {
        key: workId(local, book),
        local,
        book,
        linked: hasCloudLink(local, book),
        offline: Boolean(
          device?.available ||
            (cloud && [...versionsOf(cached, cacheKeyForBook(cloud))].length > 0),
        ),
        title: device?.title ?? book?.title ?? "",
        format: (local?.format ?? book?.file_type ?? "").toLowerCase() as ReadingFormat,
        detail:
          local?.author ||
          (book?.author && book.author !== "Autor desconhecido" ? book.author : undefined),
        category: local?.category,
        cover: device?.cover_url ?? cloud?.cover_url ?? undefined,
        checkpoint: latestCheckpoint(
          device && checkpoints[deviceProgressKey(device.id)],
          book && checkpoints[cloudProgressKey(book.id)],
          sync && device ? catalog.localProgress?.[device.id] : undefined,
          sync && book ? catalog.progress?.[book.id] : undefined,
          book ? fromVolumes.get(book.id) : undefined,
        ),
      },
      organization,
    );
    return { ...entry, device, cloud };
  });
  return { entries, organization, volumes: catalog.volumes ?? [], volumeHistory, metadata, sync };
}

function versionsOf(keys: Set<string>, prefix: string): string[] {
  if (keys.has(prefix)) return [prefix];
  return [...keys].filter((key) => key.startsWith(prefix));
}

export function progressKeyOf(entry: Pick<ShelfEntry, "device" | "cloud">): string {
  if (entry.device) return deviceProgressKey(entry.device.id);
  return cloudProgressKey(entry.cloud?.id ?? "");
}

/** Envia a posição ao servidor e só então remove a pendência local. */
export async function pushProgress(
  account: string,
  entry: Pick<ShelfEntry, "device" | "cloud">,
  checkpoint: Checkpoint,
): Promise<void> {
  const readAt = checkpoint.lastReadAt ?? Date.now();
  if (entry.cloud) await saveBookProgress(account, entry.cloud.id, checkpoint.percent, readAt);
  else if (entry.device) {
    await saveLocalBookProgress(account, entry.device.id, checkpoint.percent, readAt);
  }
  await acknowledgeCloudProgress(progressKeyOf(entry), checkpoint);
}

/** Retoma envios feitos sem rede, sem sobrescrever leituras mais novas de outro aparelho. */
export async function pushPending(account: string, entries: ShelfEntry[]): Promise<void> {
  if (!(await readSync(account))) return;
  const catalog = { ...emptyCatalog, ...(await readJson(catalogKey(account), emptyCatalog)) };
  const saved = await readCheckpoints(entries.map(progressKeyOf));
  for (const entry of entries) {
    const checkpoint = saved[progressKeyOf(entry)];
    if (!checkpoint?.pendingCloud) continue;
    const server = entry.cloud
      ? catalog.progress[entry.cloud.id]
      : entry.device && catalog.localProgress[entry.device.id];
    if ((server?.lastReadAt ?? 0) > (checkpoint.lastReadAt ?? 0)) {
      await acknowledgeCloudProgress(progressKeyOf(entry), checkpoint);
    } else {
      await pushProgress(account, entry, checkpoint).catch(() => {});
    }
  }
}
