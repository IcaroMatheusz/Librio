import { useEffect, useState } from "react";
import type { TapLayout } from "@shared/tapZones";

const SHOW_FOR = 2200;
const SEEN_KEY = "librio:tap-zones-seen:v1";

function firstTime() {
  try {
    return !localStorage.getItem(SEEN_KEY);
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Sem armazenamento, as zonas aparecem de novo na próxima leitura.
  }
}

/**
 * As zonas aparecem por um instante na primeira leitura e sempre que o
 * desenho delas muda, como o Mihon faz ao abrir um capítulo.
 */
export function useZonePreview(layout: TapLayout, inverted: boolean, rtl: boolean) {
  const [shown, setShown] = useState(firstTime);
  const [last, setLast] = useState({ layout, inverted, rtl });
  if (last.layout !== layout || last.inverted !== inverted || last.rtl !== rtl) {
    setLast({ layout, inverted, rtl });
    setShown(true);
  }
  useEffect(markSeen, []);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(false), SHOW_FOR);
    return () => window.clearTimeout(timer);
  }, [shown, last]);
  return { shown, show: () => setShown(true), hide: () => setShown(false) };
}
