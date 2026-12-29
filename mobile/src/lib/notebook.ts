import AsyncStorage from '@react-native-async-storage/async-storage';

/** Palavras dentro de uma parte da obra: capítulo no EPUB, página no PDF. Tudo conta a partir de zero. */
export type TextPlace = { section: number; word: number; count: number };
export const markColors = ['gold', 'rose', 'blue', 'green'] as const;
export type MarkColor = typeof markColors[number];
export const markSwatches: Record<MarkColor, string> = { gold: '#FEE685', rose: '#FF9EB5', blue: '#8EC5FF', green: '#7BE0B3' };
/** Acima disto, o trecho já é quase um capítulo e pesa para guardar e procurar. */
export const maxPassageWords = 600;
export const markColorLabels: Record<MarkColor, string> = { gold: 'Amarelo', rose: 'Rosa', blue: 'Azul', green: 'Verde' };

/** Um trecho do texto. Pode estar grifado, ter uma nota, estar guardado como frase, ou tudo isso. */
export type TextMark = {
  id: string; place: TextPlace; quote: string;
  /** Nome do capítulo ou "Página 12", para reconhecer o trecho na lista. */
  where?: string;
  color?: MarkColor; note?: string; sentence?: boolean;
  createdAt: number; updatedAt: number;
};
export type Character = {
  id: string; name: string; aliases: string[]; about?: string; avatar?: string;
  /** Onde o personagem foi registrado pela primeira vez. */
  since?: string;
  createdAt: number; updatedAt: number;
};
export type BookMapImage = { id: string; title: string; image: string; from?: string; createdAt: number; updatedAt: number };
export type Notebook = { version: 1; marks: TextMark[]; characters: Character[]; maps: BookMapImage[] };

export const emptyNotebook: Notebook = { version: 1, marks: [], characters: [], maps: [] };
const storageKey = (account: string | undefined, work: string) =>
  'librio:notebook:v1:' + (account ? 'account:' + account : 'device') + ':' + work;
const writes = new Map<string, Promise<unknown>>();
const listeners = new Set<(key: string, notebook: Notebook) => void>();

const isText = (value: unknown): value is string => typeof value === 'string' && !!value;
const isIndex = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;
export const isPlace = (value: unknown): value is TextPlace => {
  const place = value as Partial<TextPlace> | null | undefined;
  return isIndex(place?.section) && isIndex(place?.word) && isIndex(place?.count) && place.count > 0;
};
const list = (value: unknown): Record<string, unknown>[] => Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : [];

export function parseNotebook(raw: string | null): Notebook {
  if (!raw) return { version: 1, marks: [], characters: [], maps: [] };
  const data = JSON.parse(raw);
  // Um formato mais novo não pode ser lido pela metade e regravado por cima.
  if (data?.version !== 1) throw new Error('As anotações desta obra foram salvas por uma versão mais nova do Librio.');
  return {
    version: 1,
    marks: list(data.marks).filter((item) => isText(item.id) && isText(item.quote) && isPlace(item.place)) as unknown as TextMark[],
    characters: list(data.characters).filter((item) => isText(item.id) && isText(item.name))
      .map((item) => ({ ...item, aliases: Array.isArray(item.aliases) ? item.aliases.filter(isText) : [] })) as unknown as Character[],
    maps: list(data.maps).filter((item) => isText(item.id) && isText(item.image)) as unknown as BookMapImage[],
  };
}

export async function readNotebook(account: string | undefined, work: string) {
  const key = storageKey(account, work);
  await writes.get(key)?.catch(() => {});
  return parseNotebook(await AsyncStorage.getItem(key));
}

export function changeNotebook(account: string | undefined, work: string, change: (notebook: Notebook) => Notebook) {
  const key = storageKey(account, work);
  const task = (writes.get(key)?.catch(() => {}) ?? Promise.resolve()).then(async () => {
    const next = change(parseNotebook(await AsyncStorage.getItem(key)));
    await AsyncStorage.setItem(key, JSON.stringify(next));
    for (const listener of listeners) listener(key, next);
    return next;
  });
  writes.set(key, task);
  const forget = () => { if (writes.get(key) === task) writes.delete(key); };
  void task.then(forget, forget);
  return task;
}

/** Leva as anotações junto quando a obra troca de identidade, como ao ficar só na nuvem. */
export async function moveNotebook(account: string | undefined, from: string, to: string) {
  const { marks, characters, maps } = await readNotebook(account, from);
  if (from === to || !(marks.length + characters.length + maps.length)) return;
  const join = <T extends { id: string }>(own: T[], added: T[]) => [...new Map([...added, ...own].map((item) => [item.id, item])).values()];
  await changeNotebook(account, to, (notebook) => ({ ...notebook, marks: sortMarks(join(notebook.marks, marks)),
    characters: join(notebook.characters, characters), maps: join(notebook.maps, maps) }));
  await AsyncStorage.setItem(storageKey(account, from), JSON.stringify(emptyNotebook));
}

export function watchNotebook(account: string | undefined, work: string, listener: (notebook: Notebook) => void) {
  const own = storageKey(account, work);
  const relay = (key: string, notebook: Notebook) => { if (key === own) listener(notebook); };
  listeners.add(relay);
  return () => { listeners.delete(relay); };
}

const sortMarks = (marks: TextMark[]) => [...marks].sort((a, b) =>
  a.place.section - b.place.section || a.place.word - b.place.word || a.createdAt - b.createdAt);
export const samePlace = (a: TextPlace, b: TextPlace) => a.section === b.section && a.word === b.word && a.count === b.count;

/** Grava o trecho. O mesmo trecho nunca aparece duas vezes: as mudanças se somam ao que já existe. */
export function putMark(notebook: Notebook, mark: Omit<TextMark, 'createdAt' | 'updatedAt'>, now = Date.now()): Notebook {
  const existing = notebook.marks.find(({ id, place }) => id === mark.id || samePlace(place, mark.place));
  const next: TextMark = existing
    ? { ...existing, ...mark, id: existing.id, updatedAt: now }
    : { ...mark, createdAt: now, updatedAt: now };
  next.note = next.note?.trim() || undefined;
  const marks = notebook.marks.filter(({ id }) => id !== next.id);
  // Sem grifo, nota nem frase guardada, não sobra nada para lembrar.
  if (next.color || next.note || next.sentence) marks.push(next);
  return { ...notebook, marks: sortMarks(marks) };
}

type Kept = { id: string; createdAt: number; updatedAt: number };
function put<T extends Kept>(items: T[], item: Omit<T, 'createdAt' | 'updatedAt'> & { id: string }, now: number): T[] {
  const index = items.findIndex(({ id }) => id === item.id);
  const next = { ...item, createdAt: index < 0 ? now : items[index].createdAt, updatedAt: now } as unknown as T;
  return index < 0 ? [...items, next] : items.map((current, at) => at === index ? next : current);
}

export function putCharacter(notebook: Notebook, character: Omit<Character, 'createdAt' | 'updatedAt'>, now = Date.now()): Notebook {
  const name = character.name.trim();
  if (!name) throw new Error('Informe o nome do personagem.');
  const aliases = [...new Set(character.aliases.map((alias) => alias.trim()).filter((alias) => alias && alias !== name))];
  const characters = put(notebook.characters, { ...character, name, aliases, about: character.about?.trim() || undefined }, now)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return { ...notebook, characters };
}

export function putMap(notebook: Notebook, map: Omit<BookMapImage, 'createdAt' | 'updatedAt'>, now = Date.now()): Notebook {
  return { ...notebook, maps: put(notebook.maps, { ...map, title: map.title.trim() || 'Mapa' }, now) };
}

export function removeFrom(notebook: Notebook, kind: 'marks' | 'characters' | 'maps', id: string): Notebook {
  return { ...notebook, [kind]: (notebook[kind] as { id: string }[]).filter((item) => item.id !== id) };
}

/** Desfaz uma remoção, com o item exatamente como era. */
export function restoreTo(notebook: Notebook, removed: Partial<Pick<Notebook, 'marks' | 'characters' | 'maps'>>): Notebook {
  return { ...notebook, marks: sortMarks([...notebook.marks, ...removed.marks ?? []]),
    characters: [...notebook.characters, ...removed.characters ?? []].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    maps: [...notebook.maps, ...removed.maps ?? []].sort((a, b) => a.createdAt - b.createdAt) };
}

export type MarkFilter = 'all' | 'color' | 'note' | 'sentence';
export const markFilters: { value: MarkFilter; label: string }[] = [
  { value: 'all', label: 'Tudo' }, { value: 'color', label: 'Grifos' }, { value: 'note', label: 'Notas' }, { value: 'sentence', label: 'Salvos' },
];
export const filterMarks = (marks: TextMark[], filter: MarkFilter) =>
  filter === 'all' ? marks : marks.filter((mark) => !!mark[filter]);

/** "Corta-Ossos, o Doutor" vira dois nomes. */
export const splitAliases = (value: string) => value.split(/[,;\n]/).map((alias) => alias.trim()).filter(Boolean);

/** Onde dá para selecionar texto. Páginas em imagem não têm texto para o leitor alcançar. */
export function textSupport(format: string, mobile = false): { selectable: boolean; explanation: string } {
  if (format === 'epub') return { selectable: true, explanation: 'Selecione uma palavra ou um trecho durante a leitura para definir, grifar, anotar ou salvar.' };
  if (format === 'pdf') return mobile
    ? { selectable: false, explanation: 'No celular, as páginas de PDF são imagens e o texto não pode ser selecionado. No Librio para computador, PDFs com texto aceitam definir, grifar e anotar.' }
    : { selectable: true, explanation: 'Selecione um trecho durante a leitura para definir, grifar, anotar ou salvar. PDFs escaneados são imagens: neles não há texto para selecionar.' };
  return { selectable: false, explanation: 'Nos quadrinhos, o texto faz parte do desenho e não pode ser selecionado. Personagens e mapas funcionam normalmente.' };
}
