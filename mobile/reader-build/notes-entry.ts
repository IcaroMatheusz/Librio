import { createTextTools, type Selected } from '../src/lib/textTools';
import type { Character, TextMark } from '../src/lib/notebook';

// Anotações dentro da página do EPUB. A página não tem rede: o dicionário é consultado pelo app.
type Host = Window & { LibrioNotes?: unknown; LibrioJumpToPlace?: (section: number, word: number) => void };
const host = window as Host;

host.LibrioNotes = (content: Element, post: (type: string, data?: object) => void) => {
  const chapters = () => [...content.querySelectorAll('.chapter')];
  const tools = createTextTools(function* () {
    let index = 0;
    for (const chapter of chapters()) yield [index++, chapter] as [number, Element];
  });
  const where = (section: number) =>
    chapters()[section]?.querySelector('h1,h2,h3')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) || `Capítulo ${section + 1}`;
  const pictures = () => [...content.querySelectorAll('img')].filter((image) => image.naturalWidth >= 200 && image.naturalHeight >= 150);
  const draw = (image: HTMLImageElement, limit: number, type: string, quality: number) => {
    const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d')!;
    // JPEG não tem transparência; sem isto o fundo sairia preto.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(type, quality);
  };

  let shown = false;
  let dismissed = false;
  let timer: ReturnType<typeof setTimeout>;
  const describe = (passage: Pick<Selected, 'place' | 'quote'>) => ({ place: passage.place, quote: passage.quote, where: where(passage.place.section) });
  document.addEventListener('selectionchange', () => {
    clearTimeout(timer);
    // As alças do Android mudam a seleção muitas vezes até o dedo parar.
    timer = setTimeout(() => {
      const passage = tools.selection();
      if (!passage && !shown) return;
      shown = !!passage;
      post('selection', passage ? { passage: describe(passage), whole: describe(tools.sentence(passage)) } : {});
    }, 220);
  });
  window.addEventListener('pointerdown', () => { dismissed = shown; }, true);

  return {
    show: (marks: TextMark[], people: Character[]) => tools.paint(marks, people),
    clear: () => window.getSelection()?.removeAllRanges(),
    /** O toque era das anotações, e não do leitor. */
    tap(x: number, y: number) {
      if (dismissed) { dismissed = false; return true; }
      const hit = tools.hit(x, y);
      if (hit) post('note-hit', { kind: hit.kind, id: hit.id });
      return !!hit;
    },
    go(mark: Pick<TextMark, 'place' | 'quote'>) {
      const word = (tools.find(mark) ?? mark.place).word;
      host.LibrioJumpToPlace?.(mark.place.section, word);
    },
    pictures: () => post('pictures', { pictures: pictures().slice(0, 60).map((image) => draw(image, 220, 'image/jpeg', 0.7)) }),
    picture(index: number) {
      const image = pictures()[index];
      if (image) post('picture', { data: draw(image, 3600, 'image/jpeg', 0.92) });
    },
  };
};
