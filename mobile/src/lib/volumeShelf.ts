import { compareChapterTitles } from './chapterNavigation';
import type { EditorialEntry } from './editorialEntry';
import type { Collection } from './organization';
import { editorialSearch } from './seriesSuggestions';
import type { ShelfVolume } from './types';

export type VolumeSort = 'name' | 'created' | 'recent' | 'progress';
export const volumeSortOptions: ReadonlyArray<{ value: VolumeSort; label: string }> = [
  { value: 'name', label: 'Nome' }, { value: 'created', label: 'Criação' },
  { value: 'recent', label: 'Última leitura' }, { value: 'progress', label: 'Progresso' },
];
export const featuredVolumeLimit = 12;
const remotePrefix = 'remote-volume:';

export type VolumeCardModel = {
  collection: Collection;
  chapterCount: number;
  cover?: string;
  coverBook?: EditorialEntry['book'];
  nextCover?: string;
  progress?: number;
  readAt: number;
  position: number;
};

export function mergeVolumeCollections(groups: Collection[], remote: ShelfVolume[]) {
  const volumes = new Map<string, Collection>();
  for (const volume of remote) {
    const id = remotePrefix + volume.id;
    const createdAt = Date.parse(volume.created_at ?? '');
    volumes.set(id, { id, kind: 'volume', title: volume.title, author: volume.author,
      createdAt: Number.isFinite(createdAt) ? createdAt : undefined,
      members: [...volume.chapters].sort((a, b) => a.chapter_number - b.chapter_number)
        .map(({ book_id }) => ({ work: 'cloud:' + book_id })) });
  }
  // The remote cache is newest-first. Local collection insertion order is oldest-first.
  const ordered = new Map([...volumes].reverse());
  for (const group of groups) {
    if (group.kind !== 'volume') continue;
    ordered.set(group.id, { ...group, createdAt: group.createdAt ?? volumes.get(group.id)?.createdAt });
  }
  return [...ordered.values()];
}

export function volumeCards(volumes: Collection[], entries: ReadonlyMap<string, EditorialEntry>, reading: Record<string, number>) {
  return volumes.map((collection, position): VolumeCardModel => {
    const seen = new Set<string>();
    let readAt = reading[collection.id] ?? 0;
    let total = 0;
    let available = 0;
    let cover: string | undefined;
    let coverBook: EditorialEntry['book'];
    let nextCover: string | undefined;
    for (const { work } of collection.members) {
      const entry = entries.get(work);
      const key = entry?.key ?? work;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!entry) continue;
      available++;
      if (!cover && entry.cover) cover = entry.cover;
      else if (!nextCover && entry.cover) nextCover = entry.cover;
      if (!coverBook && entry.book?.cover_url) coverBook = entry.book;
      const { checkpoint } = entry;
      total += Number.isFinite(checkpoint.percent) ? Math.min(100, Math.max(0, checkpoint.percent)) : 0;
      const context = checkpoint.context;
      const legacy = !context && checkpoint.volumeId && remotePrefix + checkpoint.volumeId === collection.id;
      if (legacy || (context?.kind === 'volume' && context.id === collection.id)) readAt = Math.max(readAt, checkpoint.lastReadAt ?? 0);
    }
    return { collection, chapterCount: seen.size, cover: collection.cover || cover, coverBook, nextCover,
      progress: available ? Math.round(total / available) || undefined : undefined, readAt, position };
  });
}

export function findVolumes(cards: VolumeCardModel[], query: string, sort: VolumeSort) {
  const terms = editorialSearch(query).split(' ').filter(Boolean);
  const filtered = terms.length ? cards.filter(({ collection }) => {
    const name = editorialSearch(collection.title);
    return terms.every((term) => name.includes(term));
  }) : [...cards];
  function byCreated(a: VolumeCardModel, b: VolumeCardModel) {
    return (b.collection.createdAt ?? 0) - (a.collection.createdAt ?? 0) || b.position - a.position;
  }
  return filtered.sort((a, b) => {
    if (sort === 'name') return compareChapterTitles(a.collection.title, b.collection.title) || byCreated(a, b);
    if (sort === 'recent') return b.readAt - a.readAt || byCreated(a, b);
    if (sort === 'progress') return (b.progress ?? 0) - (a.progress ?? 0) || b.readAt - a.readAt || byCreated(a, b);
    return byCreated(a, b);
  });
}

export function volumeLayout(width: number, gap: number) {
  const columns = width >= 600 ? Math.min(4, Math.max(2, Math.floor((width + gap) / (245 + gap))))
    : width >= 300 + gap ? 2 : 1;
  return { columns, cardWidth: Math.max(1, (width - gap * (columns - 1)) / columns) };
}
