import { useSyncExternalStore } from "react";

export const DOCK_KEY = "librio:map-dock-width";
/** Abaixo disto não sobra largura para o livro e o mapa lado a lado. */
const ROOM = "(min-width: 900px)";
const subscribe = (notify: () => void) => {
  const query = window.matchMedia(ROOM);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
export const useDockRoom = () => useSyncExternalStore(subscribe, () => window.matchMedia(ROOM).matches);

export const clampDock = (width: number) => Math.round(Math.max(300, Math.min(window.innerWidth * 0.6, width)));
export function loadDockWidth() {
  const saved = Number(localStorage.getItem(DOCK_KEY));
  return clampDock(saved > 0 ? saved : window.innerWidth * 0.32);
}
