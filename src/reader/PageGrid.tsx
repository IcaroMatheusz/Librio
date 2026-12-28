import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import { Dialog } from "../ui/controls";
import type { PageSource } from "./pageSource";

export function PageThumb({ source, index, className = "" }: { source: PageSource; index: number; className?: string }) {
  const [thumb, setThumb] = useState<{ index: number; url: string }>();
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      source.thumbnail(index).then(
        (url) => active && setThumb({ index, url }),
        () => {},
      );
    }, 60);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [index, source]);
  const { width, height } = source.sizes[index];
  return (
    <span className={`block overflow-hidden rounded bg-hover ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      {thumb?.index === index && <img src={thumb.url} alt="" className="block size-full object-contain" />}
    </span>
  );
}

function GridItem({ source, index, current, read, onPick }: { source: PageSource; index: number; current: boolean; read: boolean; onPick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (current) element.scrollIntoView({ block: "center" });
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "300px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [current]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onPick}
      aria-current={current ? "page" : undefined}
      aria-label={`Ir para a página ${index + 1}${read ? ", já lida" : ""}`}
      className={`relative flex flex-col justify-end gap-1.5 rounded-lg p-1.5 text-xs font-semibold tabular-nums hover:bg-hover ${
        current ? "bg-tint text-accent-text" : "text-mute"
      }`}
    >
      {near ? <PageThumb source={source} index={index} className={read ? "opacity-55" : ""} /> : <span className="block aspect-2/3" />}
      {read && (
        <span aria-hidden="true" className="absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-full bg-accent text-on-accent shadow">
          <Check size={12} strokeWidth={3} />
        </span>
      )}
      {index + 1}
    </button>
  );
}

export function PageGrid({ source, page, onPick, onClose }: { source: PageSource; page: number; onPick: (page: number) => void; onClose: () => void }) {
  return (
    <Dialog wide title={`Páginas (${source.count})`} onClose={onClose}>
      <p className="mb-3 text-sm text-mute">
        {page > 0 ? `As páginas antes da ${page + 1} estão marcadas como lidas.` : "Você está no começo da obra."}
      </p>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
        {source.sizes.map((_, index) => (
          <GridItem key={index} source={source} index={index} current={index === page} read={index < page} onPick={() => onPick(index)} />
        ))}
      </div>
    </Dialog>
  );
}
