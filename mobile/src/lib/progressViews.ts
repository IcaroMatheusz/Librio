// The progress chip of the readers: each tap shows another way of telling how far the reading is.

export type ProgressView = 'time' | 'chapter' | 'percent' | 'left';
export const progressViews: readonly ProgressView[] = ['time', 'chapter', 'percent', 'left'];

export type ProgressFacts = {
  /** Current page or screen, counted from 1. */
  position: number;
  total: number;
  percent: number;
  /** "faltam 12 min", as the pace estimate tells it. */
  time?: string;
  /** Time left in the current chapter, when the work has chapters inside it. */
  chapterTime?: string;
  unit: 'página' | 'tela';
};

export function isProgressView(value: unknown): value is ProgressView {
  return typeof value === 'string' && (progressViews as readonly string[]).includes(value);
}

/** The views that make sense for this work, in the order the chip goes through them. */
export function availableViews(facts: ProgressFacts): ProgressView[] {
  return progressViews.filter((view) => {
    if (view === 'time') return !!facts.time;
    if (view === 'chapter') return !!facts.chapterTime;
    if (view === 'left') return facts.total > 1;
    return true;
  });
}

export function progressLabel(view: ProgressView, facts: ProgressFacts): string {
  const left = Math.max(0, facts.total - facts.position);
  const plural = facts.unit === 'página' ? 'páginas' : 'telas';
  switch (view) {
    case 'time': return facts.time ?? `${Math.round(facts.percent)}% lido`;
    case 'chapter': return `${facts.chapterTime} no capítulo`;
    case 'left': return left === 0 ? `Última ${facts.unit}` : `${left === 1 ? 'falta' : 'faltam'} ${left} ${left === 1 ? facts.unit : plural}`;
    default: return `${Math.round(facts.percent)}% lido`;
  }
}

/** The view after `current`. A view that does not fit this work is skipped. */
export function nextView(current: ProgressView, facts: ProgressFacts): ProgressView {
  const views = availableViews(facts);
  const index = views.indexOf(current);
  return views[(index + 1) % views.length] ?? 'percent';
}

/** A saved view that does not fit this work falls back to the first one that does. */
export function shownView(saved: ProgressView, facts: ProgressFacts): ProgressView {
  const views = availableViews(facts);
  return views.includes(saved) ? saved : views[0] ?? 'percent';
}

/** Splits the time left in the work by the share of it that is still in this chapter. */
export function chapterShare(totalSeconds: number, leftInChapter: number, leftInWork: number): string | undefined {
  if (leftInWork <= 0 || leftInChapter <= 0 || !Number.isFinite(totalSeconds)) return undefined;
  const minutes = Math.max(1, Math.round((totalSeconds * Math.min(1, leftInChapter / leftInWork)) / 60));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const time = hours ? `${hours} h${rest ? ` ${rest} min` : ''}` : `${minutes} min`;
  return `${minutes === 1 || hours === 1 ? 'falta' : 'faltam'} ${time}`;
}
