import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReadingContext } from './organization';
import type { ReadingFormat } from './types';

export type ActivityWork = { id: string; title: string; format: ReadingFormat; context?: ReadingContext };
type Position = { unit?: number; progress: number; final?: boolean };
export type Activity = ActivityWork & {
  session: string; date: string; start: number; end: number; duration: number;
  pages: Record<number, number>; completed: boolean; progress: number; location?: number;
};

export const idleLimit = 120_000;
export const readThreshold = 3_000;
const flushInterval = 10_000;
const activityPrefix = (account?: string) => 'librio:activity:v1:' + (account ? 'account:' + account : 'device') + ':';
const completions = new Map<string, Promise<void>>();

export function localDate(at: number | Date) {
  const date = new Date(at);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

function nextMidnight(at: number) {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}

export function createReadingActivity(work: ActivityWork, session: string, write: (entry: Activity) => void) {
  let foreground = false;
  let position: Position | undefined;
  let focusedAt = 0;
  let lastInteraction = 0;
  let current: Activity | undefined;
  let lastFlush = 0;
  let dwell = 0;
  let counted = false;
  let dirty = false;
  let started = 0;

  function flush() {
    if (!current || !dirty || current.duration < readThreshold) return;
    write({ ...current, pages: { ...current.pages } });
    dirty = false;
    lastFlush = current.end;
  }

  function tick(now: number) {
    if (!foreground || !position) return;
    const until = Math.min(now, lastInteraction + idleLimit);
    let from = Math.max(focusedAt, now - 15_000);
    focusedAt = now;
    if (until <= from) return;
    while (from < until) {
      const date = localDate(from);
      const end = Math.min(until, nextMidnight(from));
      if (current?.date !== date) {
        flush();
        current = { ...work, session, date, start: started || from, end, duration: 0, pages: {}, completed: false, progress: 0 };
      }
      const active = current!;
      const duration = end - from;
      active.end = end;
      active.duration += duration;
      active.progress = position.progress;
      if (work.format === 'epub') active.location = position.unit;
      dwell += duration;
      if (!counted && dwell >= readThreshold) {
        counted = true;
        if (work.format !== 'epub' && position.unit !== undefined) active.pages[position.unit] = (active.pages[position.unit] ?? 0) + 1;
        if (position.final) active.completed = true;
        dirty = true;
        flush();
      }
      dirty = true;
      from = end;
    }
    if (now - lastFlush >= flushInterval) flush();
  }

  return {
    activate(now: number) {
      if (foreground) return;
      foreground = true;
      started ||= now;
      focusedAt = lastInteraction = now;
    },
    interact(now: number) {
      if (!foreground) return;
      tick(now);
      lastInteraction = now;
    },
    show(next: Position, now: number) {
      tick(now);
      const changed = !position || position.unit !== next.unit || (work.format === 'epub' && position.final !== next.final);
      if (changed) { dwell = 0; counted = false; }
      position = next;
      if (changed && foreground) lastInteraction = now;
    },
    tick,
    pause(now: number) {
      tick(now);
      foreground = false;
      focusedAt = 0;
      flush();
    },
  };
}

export function storeActivity(entry: Activity, account?: string) {
  const key = activityPrefix(account) + entry.date + ':' + entry.session;
  const write = (completions.get(key)?.catch(() => {}) ?? Promise.resolve())
    .then(() => AsyncStorage.setItem(key, JSON.stringify(entry)));
  completions.set(key, write);
  const finish = () => { if (completions.get(key) === write) completions.delete(key); };
  void write.then(finish, finish);
  return write;
}

export async function listActivity(account?: string) {
  const prefix = activityPrefix(account);
  await Promise.allSettled([...completions.entries()].filter(([key]) => key.startsWith(prefix)).map(([, task]) => task));
  const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(prefix));
  const entries: Activity[] = [];
  for (let offset = 0; offset < keys.length; offset += 128) {
    const values = await AsyncStorage.multiGet(keys.slice(offset, offset + 128));
    for (const [, raw] of values) {
      try {
        const record: Activity = JSON.parse(raw ?? 'null');
        if (record && record.duration >= readThreshold && record.id && record.session && record.pages) entries.push(record);
      } catch { /* Ignore an individually unreadable snapshot. */ }
    }
  }
  return entries;
}

export type Period = 'today' | 'week' | 'month30' | 'month' | 'year' | 'all';
export const periodLabels: { key: Period; label: string }[] = [
  { key: 'today', label: 'Hoje' }, { key: 'week', label: '7 dias' }, { key: 'month30', label: '30 dias' },
  { key: 'month', label: 'Este mês' }, { key: 'year', label: 'Este ano' }, { key: 'all', label: 'Todo o período' },
];

export function shiftDate(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
function dateForKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function summarizeActivity(input: Activity[], period: Period, now = new Date()) {
  const records = [...new Map(input.map((entry) => [entry.date + ':' + entry.session, entry])).values()].sort((a, b) => a.end - b.end);
  const today = localDate(now);
  const start = {
    today, week: localDate(shiftDate(now, -6)), month30: localDate(shiftDate(now, -29)),
    month: localDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    year: localDate(new Date(now.getFullYear(), 0, 1)), all: records[0]?.date ?? today,
  }[period];
  const days = new Map<string, number>();
  const allDays = new Set<string>();
  const formats = new Map<ReadingFormat, number>();
  const works = new Map<string, { title: string; duration: number; completed: boolean }>();
  const first = new Set<string>();
  const firstCompletion = new Set<string>();
  const completed = new Map<string, ReadingFormat>();
  const fixed = new Map<string, Set<string>>();
  let visits = 0;
  let duration = 0;
  let started = 0;
  for (const entry of records) {
    if (entry.date > today) continue;
    allDays.add(entry.date);
    const isFirst = !first.has(entry.id);
    first.add(entry.id);
    const newlyCompleted = entry.completed && !firstCompletion.has(entry.id);
    if (entry.completed) firstCompletion.add(entry.id);
    if (entry.date < start) continue;
    if (isFirst) started += 1;
    days.set(entry.date, (days.get(entry.date) ?? 0) + entry.duration);
    formats.set(entry.format, (formats.get(entry.format) ?? 0) + entry.duration);
    const existing = works.get(entry.id);
    works.set(entry.id, { title: entry.title, duration: (existing?.duration ?? 0) + entry.duration, completed: !!existing?.completed || entry.completed });
    if (newlyCompleted) completed.set(entry.id, entry.format);
    duration += entry.duration;
    if (entry.format !== 'epub') {
      const unique = fixed.get(entry.id) ?? new Set<string>();
      for (const [page, count] of Object.entries(entry.pages)) { unique.add(page); visits += count; }
      fixed.set(entry.id, unique);
    }
  }
  let longest = 0;
  let streak = 0;
  let last = '';
  for (const day of [...allDays].sort()) {
    streak = last && localDate(shiftDate(dateForKey(last), 1)) === day ? streak + 1 : 1;
    last = day;
    longest = Math.max(streak, longest);
  }
  const current = last === today || last === localDate(shiftDate(now, -1)) ? streak : 0;
  const calendarDays = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
    Date.UTC(dateForKey(start).getFullYear(), dateForKey(start).getMonth(), dateForKey(start).getDate())) / 86_400_000) + 1;
  const pages = [...fixed.values()].reduce((sum, set) => sum + set.size, 0);
  const comics = [...completed.values()].filter((format) => format === 'cbr' || format === 'cbz').length;
  const months = new Map<string, number>();
  for (const [date, time] of days) months.set(date.slice(0, 7), (months.get(date.slice(0, 7)) ?? 0) + time);
  return { days, duration, average: duration / Math.max(calendarDays, 1), pages, rereads: visits - pages, comics,
    books: completed.size - comics, started, current, longest, months,
    formats: [...formats].sort((a, b) => b[1] - a[1]), mostRead: [...works.values()].sort((a, b) => b.duration - a.duration).slice(0, 5) };
}
