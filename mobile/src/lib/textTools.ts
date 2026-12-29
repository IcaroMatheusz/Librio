import type { Character, MarkColor, TextMark, TextPlace } from './notebook';

// Roda dentro da página do livro: no leitor do desktop e, empacotado, na WebView do celular.
export type TextWord = { node: Text; offset: number; text: string };
export type Selected = { place: TextPlace; quote: string; rect: { left: number; top: number; right: number; bottom: number } };
export type Hit = { kind: 'mark' | 'character'; id: string };
type Named = Pick<Character, 'id' | 'name' | 'aliases'>;
type Placed = { section: number; word: number; count: number; hit: Hit };

const skipped = 'script,style,rt,[hidden],[aria-hidden="true"]';
const blocks = 'p,div,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,dd,dt,pre,figcaption,section,article';
const abbreviation = /^["“‘'(«]*(sr|sra|srta|dr|dra|prof|profa|st|sto|sta|mr|mrs|ms|vol|cap|pág|p|n|art)\.$/i;
const longest = 80;

export function indexText(root: Element): TextWord[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest(skipped) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const words: TextWord[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    for (const match of node.data.matchAll(/\S+/g)) words.push({ node, offset: match.index, text: match[0] });
  }
  return words;
}

const blockOf = (word: TextWord) => word.node.parentElement?.closest(blocks);

/** `spaced`: no PDF cada pedaço de linha é um elemento, sem os espaços entre eles. */
export function quoteOf(words: TextWord[], start: number, count: number, spaced = false) {
  let quote = '';
  for (let index = start; index < Math.min(words.length, start + count); index += 1) {
    const word = words[index];
    const before = words[index - 1];
    // Uma capitular separada do resto da palavra continua grudada nela.
    const glued = !spaced && index > start && before.node !== word.node && word.offset === 0 &&
      before.offset + before.text.length === before.node.data.length && blockOf(before) === blockOf(word) &&
      before.node.parentElement?.nextElementSibling?.tagName !== 'BR';
    quote += (index > start && !glued ? ' ' : '') + word.text;
  }
  return quote;
}

const compact = (value: string) => value.replace(/\s+/g, '');

/** Reencontra o trecho: primeiro onde estava; se a contagem mudou, a ocorrência mais próxima. */
export function locateQuote(words: readonly { text: string }[], place: Pick<TextPlace, 'word' | 'count'>, quote: string) {
  const target = compact(quote);
  const countAt = (start: number) => {
    let read = '';
    for (let index = start; index < words.length && read.length < target.length; index += 1) {
      read += words[index].text;
      if (!target.startsWith(read)) return 0;
      if (read.length === target.length) return index - start + 1;
    }
    return 0;
  };
  if (!target) return undefined;
  for (let distance = 0; distance < Math.max(place.word + 1, words.length - place.word); distance += 1) {
    for (const start of distance ? [place.word - distance, place.word + distance] : [place.word]) {
      const count = start >= 0 && start < words.length ? countAt(start) : 0;
      if (count) return { word: start, count };
    }
  }
  return undefined;
}

export const bareWord = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/['’]s$/u, '');

/** Onde os personagens são citados. O texto precisa trazer inicial maiúscula: "Rosa" não marca "rosa". */
export function findNames(words: readonly { text: string }[], people: readonly Named[]) {
  const byFirst = new Map<string, { id: string; parts: string[] }[]>();
  for (const { id, name, aliases } of people) {
    for (const label of [name, ...aliases]) {
      const parts = label.split(/\s+/).map((part) => bareWord(part).toLocaleLowerCase()).filter(Boolean);
      if (!parts.length) continue;
      const same = byFirst.get(parts[0]) ?? [];
      same.push({ id, parts });
      byFirst.set(parts[0], same.sort((a, b) => b.parts.length - a.parts.length));
    }
  }
  const found: { word: number; count: number; id: string }[] = [];
  if (!byFirst.size) return found;
  for (let index = 0; index < words.length; index += 1) {
    const bare = bareWord(words[index].text);
    const first = bare[0];
    if (!first || (first === first.toLocaleLowerCase() && first !== first.toLocaleUpperCase())) continue;
    const match = byFirst.get(bare.toLocaleLowerCase())?.find(({ parts }) =>
      parts.every((part, at) => bareWord(words[index + at]?.text ?? '').toLocaleLowerCase() === part));
    if (!match) continue;
    found.push({ word: index, count: match.parts.length, id: match.id });
    index += match.parts.length - 1;
  }
  return found;
}

/** A frase inteira em volta do trecho escolhido, sem sair do parágrafo. */
export function sentenceAround(words: TextWord[], start: number, count: number) {
  const ends = (word: TextWord) => /[.!?…]["”’'»)\]]*$/.test(word.text) && !abbreviation.test(word.text);
  let first = start;
  let last = Math.min(words.length, start + count) - 1;
  while (first > 0 && start - first < longest && !ends(words[first - 1]) && blockOf(words[first - 1]) === blockOf(words[first])) first -= 1;
  while (last < words.length - 1 && last - start < count + longest && !ends(words[last]) && blockOf(words[last + 1]) === blockOf(words[last])) last += 1;
  return { word: first, count: last - first + 1 };
}

function rangeOf(words: TextWord[], start: number, count: number, trimmed = false) {
  const first = words[start];
  const last = words[Math.min(words.length, start + count) - 1];
  if (!first?.node.isConnected || !last?.node.isConnected) return undefined;
  const lead = trimmed ? first.text.match(/^[^\p{L}\p{N}]+/u)?.[0].length ?? 0 : 0;
  const tail = trimmed ? last.text.match(/[^\p{L}\p{N}]+$/u)?.[0].length ?? 0 : 0;
  const range = document.createRange();
  range.setStart(first.node, first.offset + lead);
  range.setEnd(last.node, last.offset + last.text.length - tail);
  return range;
}

function selectedWords(words: TextWord[], range: Range) {
  // As duas perguntas só mudam de resposta uma vez ao longo do texto, então cabe busca binária.
  const lower = (past: (word: TextWord) => boolean) => {
    let low = 0;
    let high = words.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (past(words[middle])) high = middle;
      else low = middle + 1;
    }
    return low;
  };
  const start = lower(({ node, offset, text }) => {
    const end = offset + text.length;
    return range.comparePoint(node, end) >= 0 && !(node === range.startContainer && end === range.startOffset);
  });
  const end = lower(({ node, offset }) => range.comparePoint(node, offset) > 0 || (node === range.endContainer && offset >= range.endOffset));
  return end > start ? { word: start, count: end - start } : undefined;
}

const highlightNames = ['gold', 'rose', 'blue', 'green', 'sentence', 'character'] as const;
type HighlightName = MarkColor | 'sentence' | 'character';

/** Seleção, grifos e nomes sobre as partes do livro que estão na página agora. */
export function createTextTools(sections: () => Iterable<[number, Element]>, spaced = false) {
  const indexed = new WeakMap<Element, TextWord[]>();
  let placed: Placed[] = [];

  function wordsIn(root: Element) {
    const known = indexed.get(root);
    if (known?.length && known[0].node.isConnected && known[known.length - 1].node.isConnected) return known;
    const words = indexText(root);
    indexed.set(root, words);
    return words;
  }
  const rootOf = (section: number) => {
    for (const [index, root] of sections()) if (index === section) return root;
    return undefined;
  };
  function wordsOf(section: number) {
    const root = rootOf(section);
    return root ? wordsIn(root) : [];
  }

  return {
    wordsOf,
    /** Desenha grifos e nomes sem mexer nos elementos do livro. */
    paint(marks: readonly TextMark[], people: readonly Named[]) {
      if (typeof Highlight === 'undefined' || !CSS.highlights) return;
      const ranges = Object.fromEntries(highlightNames.map((name) => [name, [] as Range[]])) as Record<HighlightName, Range[]>;
      placed = [];
      for (const [section, root] of sections()) {
        const own = marks.filter(({ place }) => place.section === section);
        if (!own.length && !people.length) continue;
        const words = wordsIn(root);
        for (const mark of own) {
          const at = locateQuote(words, mark.place, mark.quote);
          const range = at && rangeOf(words, at.word, at.count);
          if (!range) continue;
          ranges[mark.color ?? 'sentence'].push(range);
          placed.push({ section, ...at, hit: { kind: 'mark', id: mark.id } });
        }
        for (const { word, count, id } of findNames(words, people)) {
          const range = rangeOf(words, word, count, true);
          if (!range) continue;
          ranges.character.push(range);
          placed.push({ section, word, count, hit: { kind: 'character', id } });
        }
      }
      for (const name of highlightNames) CSS.highlights.set('librio-' + name, new Highlight(...ranges[name]));
    },
    clear() {
      placed = [];
      if (typeof Highlight !== 'undefined') for (const name of highlightNames) CSS.highlights?.delete('librio-' + name);
    },
    /** O que há sob o toque. Um nome vence o grifo que o contém. */
    hit(x: number, y: number): (Hit & { rect: DOMRect }) | undefined {
      let best: { item: Placed; rect: DOMRect } | undefined;
      for (const item of placed) {
        const range = rangeOf(wordsOf(item.section), item.word, item.count);
        const rect = range && [...range.getClientRects()].find((box) => x >= box.left - 2 && x <= box.right + 2 && y >= box.top - 2 && y <= box.bottom + 2);
        if (rect && (!best || item.hit.kind === 'character' || item.count < best.item.count)) best = { item, rect };
        if (best?.item.hit.kind === 'character') break;
      }
      return best && { ...best.item.hit, rect: best.rect };
    },
    selection(): Selected | undefined {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return undefined;
      const range = selection.getRangeAt(0);
      for (const [section, root] of sections()) {
        if (!range.intersectsNode(root)) continue;
        const words = wordsIn(root);
        const chosen = selectedWords(words, range);
        if (!chosen) continue;
        const { left, top, right, bottom } = range.getBoundingClientRect();
        // Uma seleção que atravessa capítulos fica com a parte do primeiro.
        return { place: { section, ...chosen }, quote: quoteOf(words, chosen.word, chosen.count, spaced), rect: { left, top, right, bottom } };
      }
      return undefined;
    },
    sentence({ place }: Pick<Selected, 'place'>) {
      const words = wordsOf(place.section);
      const whole = sentenceAround(words, place.word, place.count);
      return { place: { section: place.section, ...whole }, quote: quoteOf(words, whole.word, whole.count, spaced) };
    },
    /** Palavra em que o trecho está hoje, para levar a leitura até ele. */
    find({ place, quote }: Pick<TextMark, 'place' | 'quote'>) {
      return locateQuote(wordsOf(place.section), place, quote);
    },
  };
}
export type TextTools = ReturnType<typeof createTextTools>;
