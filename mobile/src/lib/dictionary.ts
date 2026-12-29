import AsyncStorage from '@react-native-async-storage/async-storage';

// Wikcionário em português: sem chave e sem cadastro. Só a palavra escolhida é enviada.
const endpoint = 'https://pt.wiktionary.org/w/api.php';
const storageKey = 'librio:dictionary:v1';
const keep = 200;

export type Meaning = { kind: string; detail?: string; senses: { text: string; example?: string }[] };
export type Definition = {
  word: string;
  languages: { name: string; meanings: Meaning[] }[];
  /** Tradução para o inglês e o espanhol, quando a palavra é portuguesa. */
  translations: { language: string; words: string[] }[];
  /** Forma básica citada pelo verbete: "caminhei" leva a "caminhar". */
  base?: string;
  page: string;
};
type Cached = { at: number; value: Definition };

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" };
const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) => {
  if (name[0] !== '#') return entities[name.toLowerCase()] ?? whole;
  const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
}).replace(/\s+/g, ' ').trim();

/** Palavra ou expressão curta que faz sentido procurar no dicionário. */
export function dictionaryTerm(selection: string) {
  const term = selection.replace(/\s+/g, ' ').replace(/(\p{L})- (?=\p{Ll})/gu, '$1').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return term && term.length <= 60 && term.split(' ').length <= 4 && !/[|[\]{}<>#]/.test(term) ? term : undefined;
}

function parseSenses(block: string) {
  const senses: Meaning['senses'] = [];
  // Só os itens da lista principal são sentidos; as listas dentro deles trazem exemplos.
  let depth = 0;
  let text = '';
  let example = '';
  const flush = () => {
    const sense = plain(text);
    if (sense) senses.push({ text: sense, example: plain(example.split('</li>')[0]) || undefined });
    text = '';
    example = '';
  };
  for (const [token] of block.matchAll(/<[^>]+>|[^<]+/g)) {
    if (/^<(ol|ul|dl)\b/i.test(token)) depth += 1;
    else if (/^<\/(ol|ul|dl)>/i.test(token)) {
      depth -= 1;
      if (depth === 0) flush();
    } else if (depth === 1 && /^<li\b/i.test(token)) flush();
    else if (depth === 1) text += token;
    else if (depth > 1) example += token;
  }
  return senses;
}

export function parseDefinition(value: unknown): Definition | undefined {
  type Page = { title?: string; missing?: boolean; extract?: string; revisions?: { slots?: { main?: { content?: string } } }[] };
  const pages = (value as { query?: { pages?: Page[] } } | null)?.query?.pages;
  if (!Array.isArray(pages)) throw new Error('Resposta inválida do Wikcionário.');
  const page = pages[0];
  if (!page || page.missing || !page.title || !page.extract) return undefined;
  const languages: Definition['languages'] = [];
  for (const part of page.extract.split(/(?=<h[1-6]\b)/i)) {
    const heading = part.match(/^<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/i);
    if (!heading) continue;
    const name = plain(heading[2]);
    if (heading[1] === '1') { languages.push({ name, meanings: [] }); continue; }
    const body = part.slice(heading[0].length);
    const list = body.search(/<ol\b/i);
    // "Expressões", "Etimologia" e afins usam outras listas: só as numeradas trazem sentidos.
    if (list < 0 || !languages.length || /^(etimologia|pron[úu]ncia|ver tamb[ée]m|tradu[çc])/i.test(name)) continue;
    const senses = parseSenses(body.slice(list, body.search(/<\/ol>(?![\s\S]*<\/ol>)/i) + 5));
    if (senses.length) languages[languages.length - 1].meanings.push({ kind: name, detail: plain(body.slice(0, list)) || undefined, senses });
  }
  const found = languages.filter(({ meanings }) => meanings.length);
  if (!found.length) return undefined;

  const source = page.revisions?.[0]?.slots?.main?.content ?? '';
  const translations = found.some(({ name }) => /portugu/i.test(name)) ? ([['en', 'Inglês'], ['es', 'Espanhol']] as const).flatMap(([code, language]) => {
    const words = [...source.matchAll(new RegExp(`\\{\\{(?:trad|t|xlatio)\\|${code}\\|([^}]*)\\}\\}`, 'gi'))]
      .flatMap(([, list]) => list.split('|')).map((word) => word.replace(/[[\]']/g, '').trim()).filter((word) => word && !word.includes('='));
    return words.length ? [{ language, words: [...new Set(words)].slice(0, 6) }] : [];
  }) : [];
  const first = found[0].meanings[0].senses[0].text;
  const base = first.match(/(?:do verbo|plural d[eo]|feminino d[eo]|masculino d[eo]|diminutivo d[eo]|aumentativo d[eo]|particípio d[eo])\s+(?:verbo\s+)?["“]?([\p{L}-]+)["”]?\s*[.;]?$/iu)?.[1];
  return { word: page.title, languages: found, translations, base: base && base !== page.title ? base : undefined,
    page: 'https://pt.wiktionary.org/wiki/' + encodeURIComponent(page.title) };
}

let cache: Promise<Record<string, Cached>> | undefined;
const readCache = () => cache ??= AsyncStorage.getItem(storageKey).then((raw) => {
  const saved: unknown = JSON.parse(raw ?? '{}');
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, Cached> : {};
}).catch((): Record<string, Cached> => ({}));

/** Sem resultado devolve undefined; sem internet, o que já foi consultado continua disponível. */
export async function defineWord(term: string, signal: AbortSignal): Promise<Definition | undefined> {
  const saved = await readCache();
  const options = [...new Set([term.toLocaleLowerCase('pt-BR'), term])];
  for (const option of options) if (saved[option]) return saved[option].value;
  for (const option of options) {
    const params = new URLSearchParams({ action: 'query', prop: 'extracts|revisions', rvprop: 'content', rvslots: 'main',
      redirects: '1', format: 'json', formatversion: '2', origin: '*', titles: option });
    const response = await fetch(endpoint + '?' + params, { signal, headers: { Accept: 'application/json' } }).catch(() => {
      throw new Error(signal.aborted ? 'Consulta cancelada.' : 'Sem conexão com o dicionário. As palavras que você já consultou continuam disponíveis sem internet.');
    });
    if (response.status === 429) throw new Error('O Wikcionário está ocupado. Tente de novo em instantes.');
    if (!response.ok) throw new Error('O Wikcionário está indisponível agora.');
    const value = parseDefinition(await response.json());
    if (!value) continue;
    saved[option] = { at: Date.now(), value };
    for (const key of Object.keys(saved).sort((a, b) => saved[b].at - saved[a].at).slice(keep)) delete saved[key];
    await AsyncStorage.setItem(storageKey, JSON.stringify(saved)).catch(() => {});
    return value;
  }
  return undefined;
}

/** O Google Tradutor recebe o texto só quando o leitor abre o link. Do português vai para o inglês; o resto, para o português. */
export function translateLink(text: string, portugueseWord = false) {
  const portuguese = /[ãõ]|ç|\b(?:não|que|uma?|para|com|dos?|das?|ele|ela|os|as|é|em|no|na|mas|seu|sua)\b/iu;
  const english = /\b(?:the|and|of|was|you|with|his|her|that|is)\b/i;
  const target = portugueseWord || (portuguese.test(text) && !english.test(text)) ? 'en' : 'pt';
  return 'https://translate.google.com/?' + new URLSearchParams({ sl: 'auto', tl: target, op: 'translate', text: text.slice(0, 1500) });
}
