import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, ZoomIn, ZoomOut } from "lucide-react";

import { IconButton } from "../ui/controls";

const MAX = 8;
interface View {
  zoom: number;
  x: number;
  y: number;
}
const whole: View = { zoom: 1, x: 0, y: 0 };

/** Imagem que se amplia com a roda, a pinça, o duplo clique ou os botões, e se arrasta. */
export function ZoomImage({ url, alt }: { url: string; alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [view, setView] = useState(whole);

  const limit = useCallback(({ zoom, x, y }: View): View => {
    const frame = box.current;
    const picture = image.current;
    if (!frame || !picture) return whole;
    const roomX = Math.max(0, (picture.offsetWidth * zoom - frame.clientWidth) / 2);
    const roomY = Math.max(0, (picture.offsetHeight * zoom - frame.clientHeight) / 2);
    return { zoom, x: Math.max(-roomX, Math.min(roomX, x)), y: Math.max(-roomY, Math.min(roomY, y)) };
  }, []);
  /** Amplia mantendo parado o ponto sob o cursor. */
  const zoomBy = useCallback(
    (factor: number, clientX?: number, clientY?: number) =>
      setView((current) => {
        const frame = box.current?.getBoundingClientRect();
        if (!frame) return current;
        const zoom = Math.max(1, Math.min(MAX, current.zoom * factor));
        const x = (clientX ?? frame.left + frame.width / 2) - frame.left - frame.width / 2;
        const y = (clientY ?? frame.top + frame.height / 2) - frame.top - frame.height / 2;
        const ratio = zoom / current.zoom;
        return limit({ zoom, x: x - (x - current.x) * ratio, y: y - (y - current.y) * ratio });
      }),
    [limit],
  );

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomBy(Math.exp(-event.deltaY * 0.002), event.clientX, event.clientY);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    const observer = new ResizeObserver(() => setView(limit));
    observer.observe(element);
    return () => {
      element.removeEventListener("wheel", onWheel);
      observer.disconnect();
    };
  }, [limit, zoomBy]);

  return (
    <div className="relative size-full">
      <div
        ref={box}
        tabIndex={0}
        role="group"
        aria-label={`${alt}. Use + e − para ampliar e as setas para mover.`}
        onKeyDown={(event) => {
          const move = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[event.key];
          if (move) setView((current) => limit({ ...current, x: current.x + move[0], y: current.y + move[1] }));
          else if (event.key === "+" || event.key === "=") zoomBy(1.4);
          else if (event.key === "-") zoomBy(1 / 1.4);
          else if (event.key === "0") setView(whole);
          else return;
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={(event) => {
          const before = pointers.current.get(event.pointerId);
          if (!before) return;
          const next = { x: event.clientX, y: event.clientY };
          const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
          pointers.current.set(event.pointerId, next);
          if (other) {
            const distance = (point: { x: number; y: number }) => Math.max(1, Math.hypot(point.x - other.x, point.y - other.y));
            zoomBy(distance(next) / distance(before), (next.x + other.x) / 2, (next.y + other.y) / 2);
          } else setView((current) => limit({ ...current, x: current.x + next.x - before.x, y: current.y + next.y - before.y }));
        }}
        onPointerUp={(event) => pointers.current.delete(event.pointerId)}
        onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        onDoubleClick={(event) => (view.zoom > 1 ? setView(whole) : zoomBy(2.5, event.clientX, event.clientY))}
        className={`grid size-full touch-none place-items-center overflow-hidden ${view.zoom > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"}`}
      >
        <img
          ref={image}
          src={url}
          alt={alt}
          draggable={false}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
          className="max-h-full max-w-full min-h-0 min-w-0 object-contain select-none"
        />
      </div>
      <div className="absolute right-3 bottom-3 flex rounded-lg border border-line bg-raised p-0.5 shadow-lg shadow-black/25">
        <IconButton label="Diminuir" icon={ZoomOut} disabled={view.zoom <= 1} onClick={() => zoomBy(1 / 1.4)} />
        <IconButton label="Ver inteiro" icon={Maximize2} disabled={view.zoom === 1} onClick={() => setView(whole)} />
        <IconButton label="Ampliar" icon={ZoomIn} disabled={view.zoom >= MAX} onClick={() => zoomBy(1.4)} />
      </div>
    </div>
  );
}
