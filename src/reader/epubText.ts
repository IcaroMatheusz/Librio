import type { EpubContentNode } from "../services/epubReaderService";

const WORD = /\S+/g;

export function wordsOf(nodes: EpubContentNode[]): string[] {
  const words: string[] = [];
  const visit = (node: EpubContentNode) => {
    if (node.text !== undefined) words.push(...(node.text.match(WORD) ?? []));
    else node.children?.forEach(visit);
  };
  nodes.forEach(visit);
  return words;
}

function* textNodes(root: Element): Generator<Text> {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) yield walker.currentNode as Text;
}

function wordRange(node: Text, match: RegExpMatchArray): Range {
  const range = document.createRange();
  range.setStart(node, match.index!);
  range.setEnd(node, match.index! + match[0].length);
  return range;
}

/** Posição na tela de uma palavra do capítulo, contada na ordem do texto. */
export function wordRect(root: Element, target: number): DOMRect | undefined {
  let count = 0;
  let last: DOMRect | undefined;
  for (const node of textNodes(root)) {
    const matches = [...node.data.matchAll(WORD)];
    if (matches.length === 0) continue;
    if (target < count + matches.length) {
      return wordRange(node, matches[target - count]).getBoundingClientRect();
    }
    count += matches.length;
    last = wordRange(node, matches[matches.length - 1]).getBoundingClientRect();
  }
  return last;
}

/** Primeira palavra ainda visível: âncora da leitura ao mudar fonte ou janela. */
export function firstVisibleWord(root: Element, isVisible: (rect: DOMRect) => boolean): number {
  let count = 0;
  const range = document.createRange();
  for (const node of textNodes(root)) {
    const matches = [...node.data.matchAll(WORD)];
    if (matches.length === 0) continue;
    range.selectNodeContents(node);
    const rects = range.getClientRects();
    if (rects.length > 0 && isVisible(rects[rects.length - 1])) {
      const index = matches.findIndex((match) => isVisible(wordRange(node, match).getBoundingClientRect()));
      return count + Math.max(0, index);
    }
    count += matches.length;
  }
  return Math.max(0, count - 1);
}
