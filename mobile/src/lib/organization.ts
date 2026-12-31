import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Book, LocalBook } from './types';
import type { BannerFrame } from './bannerFraming';

export type Editorial = {
  title?: string; author?: string; publisher?: string; year?: string; description?: string;
  language?: string; isbn?: string; identifier?: string; series?: string; issue?: string; run?: string;
  illustrator?: string; cover?: string; banner?: string; logo?: string; category?: string;
  date?: string; reference?: string;
  bannerFrame?: BannerFrame;
};
export type Member = { work: string; issue?: string };
export type Collection = Editorial & { id: string; kind: 'series' | 'volume'; title: string; members: Member[]; signature?: string; createdAt?: number };
export type Organization = { version: 1; edits: Record<string, Editorial>; groups: Collection[] };
export type ReadingContext = { kind: 'series' | 'volume' | 'category'; id: string };

export const emptyOrganization: Organization = { version: 1, edits: {}, groups: [] };
const storageKey = (account?: string) => 'librio:organization:v1:' + (account ? 'account:' + account : 'device');
const writes = new Map<string, Promise<unknown>>();

export function newLibraryId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

export function workId(local?: LocalBook, cloud?: Book) {
  if (local?.catalogId) return 'device:' + local.catalogId;
  if (local && !local.cloud?.downloaded) {
    const original = local.sourceUri ?? local.uri;
    let first = 0x811c9dc5;
    let second = 0x243f6a88;
    for (let index = 0; index < original.length; index += 1) {
      const code = original.charCodeAt(index);
      first = Math.imul(first ^ code, 0x01000193);
      second = Math.imul(second ^ code, 0x5bd1e995);
    }
    return 'legacy:' + (first >>> 0).toString(36) + '-' + (second >>> 0).toString(36);
  }
  if (cloud) return 'cloud:' + cloud.id;
  return local?.cloud ? 'cloud:' + local.cloud.id : '';
}

async function load(key: string): Promise<Organization> {
  const saved = await AsyncStorage.getItem(key);
  if (!saved) return { version: 1, edits: {}, groups: [] };
  const data = JSON.parse(saved);
  if (data.version !== 1 || !Array.isArray(data.groups) || !data.edits) throw new Error('Organização do acervo indisponível.');
  return data;
}

export async function readOrganization(account?: string) {
  const key = storageKey(account);
  await writes.get(key)?.catch(() => {});
  return load(key);
}

export function changeOrganization(account: string | undefined, change: (data: Organization) => void) {
  const key = storageKey(account);
  const task = (writes.get(key)?.catch(() => {}) ?? Promise.resolve()).then(async () => {
    const data = await load(key);
    change(data);
    await AsyncStorage.setItem(key, JSON.stringify(data));
    return data;
  });
  writes.set(key, task);
  const forget = () => { if (writes.get(key) === task) writes.delete(key); };
  void task.then(forget, forget);
  return task;
}

export function saveCollection(data: Organization, group: Collection) {
  const members = [...new Map(group.members.filter(({ work }) => !!work).map((member) => [member.work, member])).values()];
  if (group.kind === 'series') {
    const assigned = new Set(members.map(({ work }) => work));
    for (const other of data.groups) {
      if (other.kind === 'series' && other.id !== group.id) other.members = other.members.filter(({ work }) => !assigned.has(work));
    }
  }
  const index = data.groups.findIndex(({ id }) => id === group.id);
  if (index < 0) data.groups.push({ ...group, members,
    createdAt: group.createdAt ?? (group.kind === 'volume' && !group.id.startsWith('remote-volume:') ? Date.now() : undefined) });
  else data.groups[index] = { ...group, members, createdAt: data.groups[index].createdAt ?? group.createdAt };
}

export function removeCollection(data: Organization, id: string, kind: Collection['kind']) {
  data.groups = data.groups.filter((group) => group.id !== id || group.kind !== kind);
}

export function aggregateProgress(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, value) => sum + Math.min(100, Math.max(0, value || 0)), 0) / values.length) : undefined;
}

export function validReadingContext(value: unknown): value is ReadingContext {
  const context = value as Partial<ReadingContext> | null;
  return !!context && typeof context.id === 'string' && !!context.id &&
    (context.kind === 'series' || context.kind === 'volume' || context.kind === 'category');
}
