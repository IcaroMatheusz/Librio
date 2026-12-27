import type { ReadingContext } from "@shared/organization";

import { canRead, defaultContext, editionsIn } from "./reading";
import type { ShelfContextValue } from "./shelfContext";
import type { ShelfEntry } from "./shelfData";

export interface ResumeItem {
  entry: ShelfEntry;
  /** Obra cuja leitura gerou a sugestão; é ela que sai da lista ao ocultar. */
  source: ShelfEntry;
  context: ReadingContext | undefined;
  /** A edição anterior terminou e esta é a próxima da coleção. */
  isNext: boolean;
}

/** Uma entrada por coleção: a edição em andamento ou a seguinte à última concluída. */
export function resumeItems(shelf: ShelfContextValue, limit = 8): ResumeItem[] {
  const recent = shelf.entries
    .filter(({ checkpoint }) => checkpoint.lastReadAt && checkpoint.percent >= 0)
    .sort((a, b) => (b.checkpoint.lastReadAt ?? 0) - (a.checkpoint.lastReadAt ?? 0));
  const seen = new Set<string>();
  const items: ResumeItem[] = [];
  for (const source of recent) {
    if (items.length >= limit) break;
    const context = defaultContext(shelf, source);
    const group = context && context.kind !== "category" ? `${context.kind}:${context.id}` : source.key;
    if (seen.has(group) || seen.has(source.key)) continue;
    seen.add(group);
    if (source.checkpoint.hidden) continue;
    let entry: ShelfEntry | undefined = source;
    if (source.checkpoint.percent >= 100) {
      if (!context || context.kind === "category") continue;
      const editions = editionsIn(shelf, context);
      const index = editions.findIndex(({ key }) => key === source.key);
      entry = editions.slice(index + 1).find(({ checkpoint }) => checkpoint.percent < 100);
    }
    if (!entry || !canRead(entry)) continue;
    seen.add(entry.key);
    items.push({ entry, source, context, isNext: entry !== source });
  }
  return items;
}
