import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";

import type { PageSource } from "./pageSource";
import { PageView } from "./PageView";

const GAP = 6;

export interface ScrollPagesHandle {
  goTo: (page: number) => void;
  scrollBy: (amount: number) => void;
  /** A área que rola, para a rolagem automática. */
  element: () => HTMLDivElement | null;
}

interface ScrollPagesProps {
  source: PageSource;
  page: number;
  view: { width: number; height: number };
  columnWidth: number;
  onPage: (page: number, atEnd: boolean) => void;
  onTap: (event: React.MouseEvent) => void;
  onText?: () => void;
  end: ReactNode;
  ref: Ref<ScrollPagesHandle>;
}

/** Rolagem contínua: todas as alturas são conhecidas, só as páginas próximas existem no DOM. */
export function ScrollPages({ source, page, view, columnWidth, onPage, onTap, onText, end, ref }: ScrollPagesProps) {
  const container = useRef<HTMLDivElement>(null);
  const width = Math.round(columnWidth);
  const { heights, offsets, total } = useMemo(() => {
    const heights = source.sizes.map((size) => Math.round((size.height / size.width) * width));
    const offsets: number[] = [];
    let total = 0;
    for (const height of heights) {
      offsets.push(total);
      total += height + GAP;
    }
    return { heights, offsets, total };
  }, [source, width]);
  const [range, setRange] = useState<[number, number]>([page, page]);
  const place = useRef({ page, fraction: 0 });

  const locate = (y: number) => {
    let low = 0;
    let high = offsets.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (offsets[middle] <= y) low = middle;
      else high = middle - 1;
    }
    return low;
  };

  const sync = () => {
    const element = container.current;
    if (!element) return;
    const top = element.scrollTop;
    const bottom = top + element.clientHeight;
    const first = locate(Math.max(0, top - element.clientHeight));
    const last = locate(bottom + element.clientHeight);
    setRange((current) => (current[0] === first && current[1] === last ? current : [first, last]));
    const anchor = locate(top);
    place.current = { page: anchor, fraction: (top - offsets[anchor]) / heights[anchor] };
    onPage(locate(top + element.clientHeight * 0.4), bottom >= total - GAP - 2);
  };

  // Mudanças de largura mantêm o mesmo quadro na tela.
  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    const { page: anchor, fraction } = place.current;
    element.scrollTop = offsets[anchor] + fraction * heights[anchor];
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só a geometria reposiciona a leitura
  }, [offsets, view.height]);

  useImperativeHandle(ref, () => ({
    goTo(next) {
      container.current?.scrollTo({ top: offsets[next] });
    },
    scrollBy(amount) {
      container.current?.scrollBy({ top: amount, behavior: "smooth" });
    },
    element: () => container.current,
  }));

  useEffect(() => container.current?.focus({ preventScroll: true }), []);

  const visible = Array.from({ length: range[1] - range[0] + 1 }, (_, index) => range[0] + index);
  return (
    <div
      ref={container}
      tabIndex={-1}
      onScroll={sync}
      onClick={onTap}
      className="size-full overflow-x-auto overflow-y-auto outline-none"
      aria-label="Páginas em rolagem contínua"
    >
      <div className="relative mx-auto" style={{ width, height: total }}>
        {visible.map((index) => (
          <div key={index} className="absolute left-0" style={{ top: offsets[index] }}>
            <PageView source={source} index={index} size={{ width, height: heights[index] }} onText={onText} />
          </div>
        ))}
      </div>
      <div className="flex min-h-[60vh] items-center justify-center p-6">{end}</div>
    </div>
  );
}
