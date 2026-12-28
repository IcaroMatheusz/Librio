import { useLayoutEffect, useRef, type RefObject } from "react";

import type { Balloon } from "./types";

const MARGIN = 14;

/** O balão atual cresce a partir do lugar dele, sem sair da tela. */
export function BalloonOverlay({
  frame,
  stage,
  page,
  balloon,
  scale,
  view,
  size,
  clearBars,
  shade,
}: {
  frame: RefObject<HTMLDivElement | null>;
  stage: RefObject<HTMLDivElement | null>;
  page: number;
  balloon: Balloon;
  scale: number;
  view: { width: number; height: number };
  size: { width: number; height: number };
  /** Com o menu de tamanho aberto, o balão não fica atrás das barras. */
  clearBars: boolean;
  /** Escurece o resto da página para o balão se destacar. */
  shade: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = useRef<Balloon>(undefined);

  useLayoutEffect(() => {
    const element = canvas.current;
    const scroller = stage.current;
    const target = scroller?.querySelector<HTMLElement>(`[data-page="${page + 1}"]`);
    if (!element || !scroller || !target) return;

    if (shown.current !== balloon) {
      element.width = balloon.picture.width;
      element.height = balloon.picture.height;
      element.getContext("2d")!.drawImage(balloon.picture, 0, 0);
    }

    // offset* ignora a animação de troca de página, ao contrário da posição na tela.
    let left = 0;
    let top = 0;
    for (let node: HTMLElement | null = target; node && node !== frame.current; node = node.offsetParent as HTMLElement | null) {
      left += node.offsetLeft;
      top += node.offsetTop;
    }
    const width = balloon.width * size.width;
    const height = balloon.height * size.height;
    const centerX = left + (balloon.x + balloon.width / 2) * size.width;
    const centerY = top + (balloon.y + balloon.height / 2) * size.height;
    scroller.scrollTo({ left: centerX - view.width / 2, top: centerY - view.height / 2, behavior: "instant" });
    const fromX = centerX - scroller.scrollLeft;
    const fromY = centerY - scroller.scrollTop;

    const bar = (name: "header" | "footer") =>
      clearBars ? (frame.current?.querySelector<HTMLElement>(`:scope > ${name}`)?.offsetHeight ?? 0) : 0;
    const start = MARGIN + bar("header");
    const end = view.height - MARGIN - bar("footer");
    const grow = Math.min(scale, (view.width - 2 * MARGIN) / width, (end - start) / height);
    const inside = (value: number, half: number, from: number, to: number) =>
      Math.min(to - half, Math.max(from + half, value));
    const toX = inside(fromX, (width * grow) / 2, MARGIN, view.width - MARGIN);
    const toY = inside(fromY, (height * grow) / 2, start, end);

    Object.assign(element.style, {
      left: `${toX - (width * grow) / 2}px`,
      top: `${toY - (height * grow) / 2}px`,
      width: `${width * grow}px`,
      height: `${height * grow}px`,
    });
    if (shown.current !== balloon && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.animate(
        [
          { transform: `translate(${fromX - toX}px, ${fromY - toY}px) scale(${1 / grow})` },
          { transform: "none" },
        ],
        { duration: 230, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)" },
      );
    }
    shown.current = balloon;
  }, [balloon, clearBars, frame, page, scale, size.height, size.width, stage, view]);

  return (
    <div data-reader-layer aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {shade && <div className="balloon-shade absolute inset-0 bg-black/50" />}
      <canvas ref={canvas} className="absolute drop-shadow-[0_6px_18px_rgb(0_0_0/0.55)]" />
    </div>
  );
}
