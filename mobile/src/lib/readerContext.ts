import { adjacentChapters, compareChapterTitles } from './chapterNavigation';
import { cachedVolumeOrder, readCloudCatalog } from './cloudShelf';
import { entryIdentity, exactCopies, readingTarget } from './editorialShelf';
import type { ReaderTarget } from './libraryAccess';
import { localCategory, localChapters } from './local';
import { readOrganization, type ReadingContext } from './organization';
import type { Book, LocalBook } from './types';

export async function contextChapters(context: ReadingContext, local: LocalBook[], active: LocalBook | undefined, cloud: Book | undefined, userId?: string) {
  const [catalog, organization] = await Promise.all([userId ? readCloudCatalog(userId) : undefined, readOrganization(userId)]);
  const pairs = exactCopies(local, catalog?.books ?? [], userId);
  const canonical = entryIdentity(active, cloud);
  if (context.kind === 'category') {
    const title = (pair: (typeof pairs)[number]) => organization.edits[entryIdentity(pair.local, pair.book)]?.title
      ?? pair.local?.title ?? pair.local?.name ?? pair.book?.title ?? '';
    const category = (pair: (typeof pairs)[number]) => organization.edits[entryIdentity(pair.local, pair.book)]?.category
      ?? (pair.local && localCategory(pair.local));
    const explicit = Object.values(organization.edits).some((item) => item.category === context.id);
    if (explicit) {
      const order = pairs.filter((pair) => category(pair) === context.id).sort((a, b) => compareChapterTitles(title(a), title(b)));
      const neighbors = adjacentChapters(order, order.find((pair) => entryIdentity(pair.local, pair.book) === canonical || cloud && pair.book?.id === cloud.id));
      const route = (pair?: (typeof pairs)[number]) => pair && readingTarget(pair, !userId, context);
      return { count: neighbors.count, index: neighbors.index, previous: route(neighbors.previous), next: route(neighbors.next) };
    }
    const neighbors = active && localCategory(active) === context.id ? localChapters(local, active) : adjacentChapters([], undefined);
    const target = (book?: LocalBook): ReaderTarget | undefined => book && readingTarget({ local: book }, !userId, context);
    return { count: neighbors.count, index: neighbors.index, previous: target(neighbors.previous), next: target(neighbors.next) };
  }
  const collection = organization.groups.find(({ id, kind }) => id === context.id && kind === context.kind);
  const legacy = context.kind === 'volume' && context.id.startsWith('remote-volume:') && userId;
  const order = collection?.members.map(({ work }) => work) ?? (legacy
    ? (await cachedVolumeOrder(legacy, context.id.slice('remote-volume:'.length))).map((id) => 'cloud:' + id) : []);
  const byId = new Map<string, { local?: LocalBook; book?: Book }>();
  for (const pair of pairs) {
    byId.set(entryIdentity(pair.local, pair.book), pair);
    if (pair.book) byId.set('cloud:' + pair.book.id, pair);
  }
  const key = order.find((id) => id === canonical || cloud && (id === 'cloud:' + cloud.id || byId.get(id)?.book?.id === cloud.id));
  const neighbors = adjacentChapters(order, key ?? '');
  const route = (id?: string) => {
    if (!id) return undefined;
    const pair = byId.get(id);
    if (pair) return readingTarget(pair, !userId, context);
    if (id.startsWith('cloud:') && userId) return { id: id.slice(6), context: context.kind, contextId: context.id };
    return { id: 'unavailable', context: context.kind, contextId: context.id };
  };
  return { count: neighbors.count, index: neighbors.index, previous: route(neighbors.previous), next: route(neighbors.next) };
}
