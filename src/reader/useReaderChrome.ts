import { useCallback, useEffect, useRef, useState } from "react";

const HIDE_AFTER = 2600;
const EDGE = 84;

/**
 * Controles do leitor: somem sozinhos e voltam quando o ponteiro chega às
 * bordas ou no clique ao centro. Mexer o mouse sobre a página só devolve o cursor.
 */
export function useReaderChrome(autoHide = true) {
  const [visible, setVisible] = useState(true);
  const hides = useRef(autoHide);
  const [idle, setIdle] = useState(false);
  const holds = useRef(0);
  const hideTimer = useRef(0);
  const idleTimer = useRef(0);

  const show = useCallback(() => {
    setVisible(true);
    window.clearTimeout(hideTimer.current);
    if (!hides.current) return;
    hideTimer.current = window.setTimeout(() => {
      if (holds.current === 0) setVisible(false);
    }, HIDE_AFTER);
  }, []);

  // Desligado, os controles ficam até um clique no centro ou a tecla H escondê-los.
  useEffect(() => {
    hides.current = autoHide;
    if (!autoHide) window.clearTimeout(hideTimer.current);
  }, [autoHide]);

  const toggle = useCallback(() => {
    window.clearTimeout(hideTimer.current);
    setVisible((current) => !current);
  }, []);

  /** Mantém os controles enquanto há um painel aberto ou o ponteiro está sobre eles. */
  const hold = useCallback(
    (held: boolean) => {
      holds.current = Math.max(0, holds.current + (held ? 1 : -1));
      if (held) {
        window.clearTimeout(hideTimer.current);
        setVisible(true);
      } else if (holds.current === 0) show();
    },
    [show],
  );

  useEffect(() => {
    if (hides.current) {
      hideTimer.current = window.setTimeout(() => {
        if (holds.current === 0) setVisible(false);
      }, HIDE_AFTER);
    }
    let last = { x: -1, y: -1 };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      if (Math.abs(event.clientX - last.x) + Math.abs(event.clientY - last.y) < 3) return;
      last = { x: event.clientX, y: event.clientY };
      setIdle(false);
      window.clearTimeout(idleTimer.current);
      idleTimer.current = window.setTimeout(() => setIdle(true), 1800);
      if (event.clientY < EDGE || event.clientY > window.innerHeight - EDGE) show();
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.clearTimeout(hideTimer.current);
      window.clearTimeout(idleTimer.current);
    };
  }, [show]);

  return { visible, cursorHidden: idle && !visible, show, toggle, hold };
}

export type ReaderChrome = ReturnType<typeof useReaderChrome>;
