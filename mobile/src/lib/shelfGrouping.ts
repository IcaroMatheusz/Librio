import { editionLookup } from './editorialShelf';
import { aggregateProgress, type Collection } from './organization';
import { filterLibrary, type LibraryEntry, type LibraryFilters, type ReadingFilter } from './libraryEntries';
import { editorialSearch } from './seriesSuggestions';
import type { EditorialEntry } from './editorialShelf';

export type ShelfTile = { entry: LibraryEntry; group?: Collection };

export function indexCollections(entries: EditorialEntry[], series: Collection[], volumes: Collection[]) {
  const lookup = editionLookup(entries);
  const memberships = new Map<string, { group: Collection; issue?: string }>();
  const memberVolumes = new Map<string, Collection[]>();
  for (const group of series) {
    if (group.kind !== 'series') continue;
    for (const { work, issue } of group.members) {
      const edition = lookup.get(work);
      if (edition && !memberships.has(edition.key)) memberships.set(edition.key, { group, issue });
    }
  }
  for (const volume of volumes) {
    const keys = new Set(volume.members.map(({ work }) => lookup.get(work)?.key));
    for (const key of keys) {
      if (!key) continue;
      const list = memberVolumes.get(key) ?? [];
      list.push(volume);
      memberVolumes.set(key, list);
    }
  }
  return { lookup, memberships, memberVolumes };
}

export function shelfTiles(entries: EditorialEntry[], index: ReturnType<typeof indexCollections>, query: string,
  reading: ReadingFilter, filters: LibraryFilters, grouped: boolean): ShelfTile[] {
  const { lookup, memberships, memberVolumes } = index;
  const searching = !!editorialSearch(query);
  const filtered = filterLibrary(entries, query, reading, filters, (entry) => [
    entry.editorial.publisher, entry.editorial.description, entry.editorial.issue, entry.editorial.series,
    memberships.get(entry.key)?.group.title, memberships.get(entry.key)?.issue,
    ...(memberVolumes.get(entry.key) ?? []).map(({ title }) => title),
  ]);
  const seen = new Set<string>();
  const tiles: ShelfTile[] = [];
  for (const entry of filtered) {
    const membership = memberships.get(entry.key);
    const inVolume = memberVolumes.has(entry.key);
    if (!searching && filters.grouping === 'series' && !membership) continue;
    if (!searching && filters.grouping === 'individual' && (membership || inVolume)) continue;
    if (!grouped || searching) { tiles.push({ entry }); continue; }
    if (!membership) {
      if (!inVolume || filters.showVolumeWorks) tiles.push({ entry });
      continue;
    }
    if (inVolume && filters.showVolumeWorks && filters.grouping !== 'series') tiles.push({ entry });
    const { group } = membership;
    if (seen.has(group.id)) continue;
    seen.add(group.id);
    const works = [...new Set(group.members.map(({ work }) => lookup.get(work)).filter((value) => value !== undefined))];
    tiles.push({ group, entry: { ...entry, key: group.id, title: group.title, format: 'Série', local: undefined,
      cover: group.cover || works.find(({ cover }) => cover)?.cover,
      offline: works.every(({ offline }) => offline), detail: group.members.length + ' edições no acervo',
      checkpoint: { percent: aggregateProgress(works.map(({ checkpoint }) => checkpoint.percent)) ?? 0 } } });
  }
  return tiles;
}
