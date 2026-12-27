import { useEffect, useRef, useState } from "react";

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

function GridItem({ source, index, current, onPick }: { source: PageSource; index: number; current: boolean; onPick: () => void }) {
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
      aria-label={`Ir para a página ${index + 1}`}
      className={`flex flex-col justify-end gap-1.5 rounded-lg p-1.5 text-xs font-semibold tabular-nums hover:bg-hover ${
        current ? "bg-tint text-accent-text" : "text-mute"
      }`}
    >
      {near ? <PageThumb source={source} index={index} /> : <span className="block aspect-2/3" />}
      {index + 1}
    </button>
  );
}

export function PageGrid({ source, page, onPick, onClose }: { source: PageSource; page: number; onPick: (page: number) => void; onClose: () => void }) {
  return (
    <Dialog wide title={`Páginas (${source.count})`} onClose={onClose}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2">
        {source.sizes.map((_, index) => (
          <GridItem key={index} source={source} index={index} current={index === page} onPick={() => onPick(index)} />
        ))}
      </div>
    </Dialog>
  );
}
