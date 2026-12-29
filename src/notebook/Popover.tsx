import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Cartão preso a um trecho da página: abaixo dele ou, sem espaço, acima. */
export function Popover({
  anchor,
  label,
  above,
  onClose,
  children,
  className = "",
}: {
  anchor: AnchorRect;
  label: string;
  /** Prefere ficar acima, para não cobrir a continuação do texto. */
  above?: boolean;
  /** `outside`: o clique que fechou caiu fora do cartão. */
  onClose: (outside: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>();

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const place = () => {
      const { offsetWidth: width, offsetHeight: height } = element;
      const roomAbove = anchor.top - height - 10 >= 8;
      const roomBelow = anchor.bottom + height + 10 <= window.innerHeight - 8;
      const top = (above ? roomAbove || !roomBelow : roomAbove && !roomBelow) ? anchor.top - height - 10 : anchor.bottom + 10;
      const left = (anchor.left + anchor.right - width) / 2;
      setPosition({
        left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
        top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
      });
    };
    place();
    // O verbete chega depois e muda a altura do cartão.
    const observer = new ResizeObserver(place);
    observer.observe(element);
    return () => observer.disconnect();
  }, [above, anchor]);

  useEffect(() => {
    const press = (event: Event) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) onClose(true);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      onClose(false);
    };
    const resize = () => onClose(false);
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", resize);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      data-reader-layer
      style={{ ...(position ?? { left: 0, top: 0 }), visibility: position ? "visible" : "hidden" }}
      className={`enter fixed z-50 max-h-[calc(100dvh-16px)] max-w-[calc(100vw-16px)] overflow-y-auto rounded-xl border border-line bg-raised text-ink shadow-lg shadow-black/30 ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
