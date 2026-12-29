import { compareChapterTitles } from "@shared/chapterNavigation";
import type { ReadingContext } from "@shared/organization";

import type { ShelfContextValue } from "./shelfContext";
import type { ShelfEntry } from "./shelfData";

export function readPath(
  entry: Pick<ShelfEntry, "key">,
  context?: ReadingContext,
  edge?: "start" | "end",
  place?: { section: number; word: number },
): string {
  const query = new URLSearchParams();
  if (context) {
    query.set("context", context.kind);
    query.set("id", context.id);
  }
  if (edge) query.set("edge", edge);
  // Abre em uma passagem anotada, sem esquecer onde a leitura estava.
  if (place) query.set("at", `${place.section}.${place.word}`);
  const search = query.toString();
  return `/read/${encodeURIComponent(entry.key)}${search ? `?${search}` : ""}`;
}

export const workPath = (key: string) => `/work/${encodeURIComponent(key)}`;
export const collectionPath = (kind: "series" | "volume", id: string) =>
  `/${kind}/${encodeURIComponent(id)}`;

type Shelf = Pick<
  ShelfContextValue,
  "entries" | "lookup" | "series" | "volumeCollections" | "index"
>;

/** Contexto natural da obra quando ela é aberta fora de uma coleção. */
export function defaultContext(shelf: Shelf, entry: ShelfEntry): ReadingContext | undefined {
  const saved = entry.checkpoint.context;
  if (saved && editionsIn(shelf, saved).some(({ key }) => key === entry.key)) return saved;
  const series = shelf.index.memberships.get(entry.key)?.group;
  if (series) return { kind: "series", id: series.id };
  const volumes = shelf.index.memberVolumes.get(entry.key);
  if (volumes?.length === 1) return { kind: "volume", id: volumes[0].id };
  return entry.category ? { kind: "category", id: entry.category } : undefined;
}

/** Edições de uma coleção ou categoria, na ordem de leitura e sem repetir obras. */
export function editionsIn(shelf: Shelf, context: ReadingContext): ShelfEntry[] {
  if (context.kind === "category") {
    return shelf.entries
      .filter(({ category }) => category === context.id)
      .sort((a, b) => compareChapterTitles(a.title, b.title));
  }
  const groups = context.kind === "series" ? shelf.series : shelf.volumeCollections;
  const members = groups.find(({ id }) => id === context.id)?.members ?? [];
  return [
    ...new Map(
      members.flatMap(({ work }) => {
        const entry = shelf.lookup.get(work);
        return entry ? [[entry.key, entry] as const] : [];
      }),
    ).values(),
  ];
}

export function contextTitle(shelf: Shelf, context: ReadingContext): string | undefined {
  if (context.kind === "category") return context.id;
  const groups = context.kind === "series" ? shelf.series : shelf.volumeCollections;
  return groups.find(({ id }) => id === context.id)?.title;
}

/** Próxima edição a ler: a mais recente em andamento, a primeira inacabada ou a primeira. */
export function nextEdition(editions: ShelfEntry[]): ShelfEntry | undefined {
  const reading = editions
    .filter(({ checkpoint }) => checkpoint.percent < 100 && checkpoint.lastReadAt)
    .sort((a, b) => (b.checkpoint.lastReadAt ?? 0) - (a.checkpoint.lastReadAt ?? 0));
  return reading[0] ?? editions.find(({ checkpoint }) => checkpoint.percent < 100) ?? editions[0];
}

export const canRead = (entry: ShelfEntry) => entry.offline || Boolean(entry.cloud);
