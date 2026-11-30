import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Editorial } from './organization';

// Users explicitly submit their typed search text. No shelf data is used as an input.
const origin = 'https://openlibrary.org';
const storageKey = 'librio:public-bibliography:v1';
const ttl = 7 * 24 * 60 * 60 * 1000;
type Cached = { at: number; value: unknown };
let cache: Promise<Record<string, Cached>> | undefined;
let queue: Promise<unknown> = Promise.resolve();
let nextAllowed = 0;

export type CatalogResult = Editorial & { title: string; reference: string };
export const catalogFields = [
  ['title', 'Título'], ['author', 'Autoria'], ['publisher', 'Editora'], ['year', 'Ano'], ['description', 'Descrição'], ['cover', 'Capa'],
] as const;
export type CatalogField = typeof catalogFields[number][0];

function clean(value: unknown, max = 240) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) || undefined : undefined;
}

export function catalogReference(path?: string) {
  return path && /^\/works\/OL\d+W$/.test(path) ? origin + path : undefined;
}

export function parseCatalog(value: unknown): CatalogResult[] {
  const docs = (value as { docs?: unknown } | null)?.docs;
  if (!Array.isArray(docs)) throw new Error('Resposta inválida do catálogo.');
  return docs.slice(0, 10).flatMap((doc) => {
    const title = clean(doc?.title);
    const reference = typeof doc?.key === 'string' && catalogReference(doc.key) ? doc.key as string : undefined;
    if (!title || !reference) return [];
    const author = Array.isArray(doc.author_name) ? doc.author_name.slice(0, 4).map((name: unknown) => clean(name, 100)).filter(Boolean).join(', ') : undefined;
    const publisher = Array.isArray(doc.publisher) ? clean(doc.publisher[0]) : undefined;
    const year = Number.isInteger(doc.first_publish_year) && doc.first_publish_year > 0 && doc.first_publish_year <= 2100 ? String(doc.first_publish_year) : undefined;
    const cover = Number.isSafeInteger(doc.cover_i) && doc.cover_i > 0
      ? 'https://covers.openlibrary.org/b/id/' + doc.cover_i + '-M.jpg?default=false' : undefined;
    return [{ title, reference, author, publisher, year, cover }];
  });
}

function wait(ms: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.reject(new Error('Consulta cancelada.'));
  return new Promise<void>((resolve, reject) => {
    const cancel = () => { clearTimeout(timer); reject(new Error('Consulta cancelada.')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve(); }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function lookup<T>(path: string, signal: AbortSignal, parse: (value: unknown) => T): Promise<T> {
  const job = queue.catch(() => {}).then(async () => {
    cache ??= AsyncStorage.getItem(storageKey).then((raw) => {
      const stored: unknown = JSON.parse(raw ?? '{}');
      return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored as Record<string, Cached> : {};
    }).catch(() => ({}));
    const data = await cache;
    if (signal.aborted) throw new Error('Consulta cancelada.');
    const saved = data[path] as { at: number; value: T } | undefined;
    if (saved && Date.now() - saved.at < ttl) return saved.value;
    if (nextAllowed - Date.now() > 1100) {
      if (saved) return saved.value;
      throw new Error('O catálogo está ocupado. Tente novamente em instantes.');
    }
    await wait(Math.max(0, nextAllowed - Date.now()), signal);
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, 9000);
    try {
      nextAllowed = Date.now() + 1100;
      const response = await fetch(origin + path, {
        signal: controller.signal, headers: { Accept: 'application/json', 'User-Agent': 'Librio (+https://github.com/IcaroMatheusz/Librio/issues)' },
      });
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After'));
        nextAllowed = Date.now() + (Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 300) : 45) * 1000;
      }
      if (!response.ok) throw new Error('Catálogo indisponível.');
      const result = parse(await response.json());
      data[path] = { at: Date.now(), value: result };
      for (const key of Object.keys(data).sort((a, b) => data[b].at - data[a].at).slice(32)) delete data[key];
      await AsyncStorage.setItem(storageKey, JSON.stringify(data)).catch(() => {});
      return result;
    } catch {
      if (saved && !signal.aborted) return saved.value;
      throw new Error('Não foi possível consultar a Open Library. Confira sua conexão.');
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
    }
  });
  queue = job;
  return job;
}

export function searchPublicCatalog(manualQuery: string, signal: AbortSignal) {
  const title = clean(manualQuery, 140);
  if (!title || title.length < 2) return Promise.resolve([]);
  const params = new URLSearchParams({ title, fields: 'key,title,author_name,first_publish_year,publisher,cover_i', lang: 'pt', limit: '10' });
  return lookup('/search.json?' + params, signal, parseCatalog);
}

export async function describeCatalogResult(result: CatalogResult, signal: AbortSignal): Promise<CatalogResult> {
  const description = catalogReference(result.reference) ? await lookup(result.reference + '.json', signal, (response) => {
    const value = (response as { description?: string | { value?: string } } | null)?.description;
    return clean(typeof value === 'object' ? value?.value : value, 4000) ?? '';
  }) : '';
  return { ...result, description: description || undefined };
}

export function selectCatalogFields(current: Editorial, found: Editorial, selected: ReadonlySet<CatalogField>): Editorial {
  const changes: Editorial = {};
  for (const [field] of catalogFields) {
    if (selected.has(field) && found[field]) changes[field] = found[field];
  }
  if (!Object.keys(changes).length) return current;
  if (changes.year && changes.year !== current.year) changes.date = changes.year;
  return { ...current, ...changes, reference: found.reference };
}
