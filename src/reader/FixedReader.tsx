import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Frame,
  Grid2x2,
  Keyboard,
  ListOrdered,
  MessageCircle,
  MoveHorizontal,
  Pause,
  Play,
  RectangleVertical,
  ScrollText,
  SlidersHorizontal,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import type { ProgressFacts } from "@shared/progressViews";
import { tapAction } from "@shared/tapZones";

import { capturePages } from "../notebook/captures";
import { useReadingNotes } from "../notebook/useReadingNotes";
import { usePinchZoom } from "../hooks/usePinchZoom";
import { isDesktopApp } from "../services/localBooksService";
import { IconButton, Segmented, Switch } from "../ui/controls";
import { useToast } from "../ui/toastContext";
import { BalloonEditor } from "./balloons/BalloonEditor";
import { BalloonOverlay } from "./balloons/BalloonOverlay";
import type { Box } from "./balloons/types";
import { useBalloons } from "./balloons/useBalloons";
import { useCorrections } from "./balloons/useCorrections";
import { buildSheets, fitsDouble, measureSheet, percentAt, pixelWidth, sheetOf, type ReadingMode } from "./layout";
import { PageGrid, PageThumb } from "./PageGrid";
import { PageSlider } from "./PageSlider";
import type { PageSource } from "./pageSource";
import { flipPage, placePages, type PlacedPage } from "./pageFlip";
import { PageView } from "./PageView";
import { ProgressChip } from "./ProgressChip";
import { PanelGroup, PanelSection, ReaderBars, ReaderPanel } from "./ReaderChrome";
import { BalloonLookOption, ComfortOptions, DimOption, ProgressOption, ScrollSpeedOption, TouchOptions } from "./ReaderOptions";
import { BALLOON_SIZES, type ReaderSettings } from "./readerSettings";
import { ReturnSpot } from "./ReturnSpot";
import { ScrollPages, type ScrollPagesHandle } from "./ScrollPages";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { activatesControl, isTyping } from "./shortcuts";
import { TapZonesPreview } from "./TapZones";
import { useAutoScroll } from "./useAutoScroll";
import { useCrops } from "./useCrops";
import { useZonePreview } from "./useZonePreview";
import { useFullscreen } from "./useFullscreen";
import type { ReaderChrome } from "./useReaderChrome";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 5;
const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

const backdrops: Record<ReaderSettings["backdrop"], string> = {
  ink: "#0f111a",
  black: "#000000",
  paper: "#e9e1d2",
};

interface FixedReaderProps {
  source: PageSource;
  /** Identidade da obra, para guardar as correções dos balões. */
  work: string;
  format: string;
  /** Posição salva, quando a obra abriu em uma passagem pedida. */
  savedPage?: number;
  initialPage: number;
  title: string;
  subtitle?: string;
  settings: ReaderSettings;
  update: (change: Partial<ReaderSettings>) => void;
  chrome: ReaderChrome;
  onBack: () => void;
  onPosition: (page: number, lastVisible: number) => void;
  /** A leitura passou da última página (1) ou voltou antes da primeira (-1). */
  onLeave: (direction: -1 | 1) => void;
  /** Avisos como "Salvo aqui", ao lado do progresso. */
  status: ReactNode;
  /** Tempo que falta, pelo ritmo de quem lê. */
  remaining?: { time: string; basis: string };
  editions: ReactNode;
  /** A obra faz parte de uma coleção com outras edições. */
  inCollection: boolean;
  endOfScroll: ReactNode;
}

export function FixedReader({
  source,
  work,
  format,
  savedPage,
  initialPage,
  title,
  subtitle,
  settings,
  update,
  chrome,
  onBack,
  onPosition,
  onLeave,
  status,
  remaining,
  editions,
  inCollection,
  endOfScroll,
}: FixedReaderProps) {
  const { mode, spread, coverAlone, fit, backdrop, turn, scrollWidth, balloonScale, balloonShade, tapLayout, tapInverted, dim } = settings;
  const [page, setPage] = useState(initialPage);
  const [atEnd, setAtEnd] = useState(false);
  const [direction, setDirection] = useState<-1 | 1>(1);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [panel, setPanel] = useState<"display" | "balloons" | "pages" | "help" | null>(null);
  const [pageInput, setPageInput] = useState<string>();
  /** Página de onde um salto saiu, para voltar a ela. */
  const [origin, setOrigin] = useState(savedPage);
  const [autoScroll, setAutoScroll] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<ScrollPagesHandle>(null);
  const pageField = useRef<HTMLInputElement>(null);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
  const pinch = usePinchZoom(zoom, setZoom, 1, MAX_ZOOM);
  const scrolling = mode === "scroll";
  const manga = mode === "manga";
  const canGuide = isDesktopApp();
  // Quadro a quadro não usa o modelo dos balões, então funciona também no site.
  const panelMode = settings.panels && !scrolling;
  const balloonMode = canGuide && settings.balloons && !scrolling && !panelMode;
  const guided = balloonMode || panelMode;
  const zones = useZonePreview(tapLayout, tapInverted, manga);
  const scrollingOn = autoScroll && scrolling;
  useAutoScroll(() => scroller.current?.element(), settings.scrollSpeed, scrollingOn, () => setAutoScroll(false));

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setView({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const double =
    !scrolling &&
    (spread === "on" ||
      (spread === "auto" && fit === "page" && fitsDouble(source.sizes, view.width, view.height)));
  const sheets = useMemo(
    () => buildSheets(source.sizes, double, coverAlone),
    [coverAlone, double, source],
  );
  const current = sheetOf(sheets, page);
  const sheet = sheets[current];

  // Folhear: a folha que sai continua viva fora da árvore e gira por cima da nova.
  const sheetNode = useRef<HTMLDivElement>(null);
  const leaving = useRef<{ key: string; pages: PlacedPage[] }>(undefined);
  const sheetKey = sheet?.join("-") ?? "";
  useLayoutEffect(() => {
    const node = sheetNode.current;
    const host = frame.current;
    const previous = leaving.current;
    leaving.current = node ? { key: sheetKey, pages: placePages(node) } : undefined;
    if (turn !== "flip" || scrolling || zoom !== 1 || !node || !host || !previous || previous.key === sheetKey) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return flipPage({ host, from: previous.pages, to: node, forward: direction * (manga ? -1 : 1) > 0 });
    // A posição da folha muda com a janela; o giro só acontece quando ela troca.
  }, [sheetKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const node = sheetNode.current;
    if (node && leaving.current) leaving.current.pages = placePages(node);
  }, [view, zoom, fit]);
  // O corte de bordas fica de fora dos modos guiados: os balões e quadros são medidos na página inteira.
  const cropping = settings.crop && !guided && !scrolling;
  const nearby = useMemo(
    () => [sheets[current], sheets[current + 1], sheets[current - 1], sheets[current + 2]].flatMap((item) => item ?? []),
    [current, sheets],
  );
  const cropOf = useCrops(source, nearby, cropping);
  const shownSize = useCallback(
    (index: number) => {
      const size = source.sizes[index];
      const box: Box | undefined = cropOf(index);
      return box ? { width: size.width * box.width, height: size.height * box.height } : size;
    },
    [cropOf, source],
  );
  const measured = measureSheet(sheet.map(shownSize), view, fit, zoom);
  const lastVisible = scrolling ? (atEnd ? source.count - 1 : page) : sheet[sheet.length - 1];

  useEffect(() => onPosition(page, lastVisible), [lastVisible, onPosition, page]);
  // Chegar de novo ao lugar guardado, por qualquer caminho, já é ter voltado.
  if (origin !== undefined && !scrolling && sheet.includes(origin)) setOrigin(undefined);

  // Modo balões: a folha atual primeiro, depois as próximas e a anterior.
  const balloonPages = nearby;
  const { corrections, save: saveBalloons } = useCorrections(work);
  const [editing, setEditing] = useState(false);
  const notify = useToast();
  const finder = useBalloons(source, balloonPages, manga, corrections, guided, panelMode);
  const [spot, setSpot] = useState<{ page: number; at: number }>();
  // Na página dupla, a leitura começa assim que a primeira página fica pronta.
  const missing = sheet.findIndex((index) => !finder.of(index));
  const pending = guided && !finder.failed && missing >= 0;
  const balloons = guided
    ? sheet
        .slice(0, missing < 0 ? sheet.length : missing)
        .flatMap((index) => finder.of(index)!.map((balloon) => ({ index, balloon })))
    : [];
  const spotAt = guided && spot?.page === sheet[0] ? spot.at : -1;
  // Voltando, espera a folha inteira para mostrar o último balão dela.
  const balloonAt = pending && spotAt >= balloons.length ? -1 : Math.min(spotAt, balloons.length - 1);
  const shownBalloon = balloons[balloonAt];
  const balloonCount = balloons.length;

  // Deixa prontas a próxima folha e a anterior.
  useEffect(() => {
    if (scrolling) return;
    const timer = window.setTimeout(() => {
      for (const next of [sheets[current + 1], sheets[current - 1], sheets[current + 2]]) {
        if (!next) continue;
        // O tamanho precisa ser o mesmo da folha na tela, ou a página seria desenhada outra vez.
        const sizes = measureSheet(next.map(shownSize), view, fit, zoom);
        next.forEach((index, position) => {
          if (source.image) void source.image(index).catch(() => {});
          else void source.canvas?.(index, pixelWidth(sizes[position].width), true).catch(() => {});
        });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [current, fit, scrolling, sheets, shownSize, source, view, zoom]);

  const goTo = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(source.count - 1, next));
      setDirection(target >= page ? 1 : -1);
      if (scrolling) scroller.current?.goTo(target);
      else {
        setPage(sheets[sheetOf(sheets, target)][0]);
        stage.current?.scrollTo({ top: 0 });
      }
    },
    [page, scrolling, sheets, source],
  );

  /** Saltos longos guardam o lugar de onde saíram. */
  const jump = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(source.count - 1, next));
      if (Math.abs(target - page) > 2 && origin === undefined) setOrigin(page);
      goTo(target);
    },
    [goTo, origin, page, source],
  );

  const step = useCallback(
    (delta: -1 | 1) => {
      setSpot(undefined);
      if (scrolling) {
        const target = page + delta;
        if (target < 0 || target >= source.count) onLeave(delta);
        else scroller.current?.goTo(target);
        return;
      }
      const next = sheets[current + delta];
      if (!next) {
        onLeave(delta);
        return;
      }
      setDirection(delta);
      setPage(next[0]);
      // Ao voltar em páginas ampliadas, a leitura continua do fim da página anterior.
      requestAnimationFrame(() => {
        const element = stage.current;
        if (!element) return;
        element.scrollTop = delta > 0 ? 0 : element.scrollHeight;
        element.scrollLeft = (element.scrollWidth - element.clientWidth) * (delta > 0 === manga ? 1 : 0);
      });
    },
    [current, manga, onLeave, page, scrolling, sheets, source],
  );

  /** Espaço avança dentro da página ampliada e só depois troca de página. */
  const advance = useCallback(
    (delta: -1 | 1) => {
      if (scrolling) {
        scroller.current?.scrollBy(delta * view.height * 0.86);
        return;
      }
      const element = stage.current;
      if (element) {
        const room =
          delta > 0
            ? element.scrollHeight - element.clientHeight - element.scrollTop
            : element.scrollTop;
        if (room > 4) {
          element.scrollBy({ top: delta * element.clientHeight * 0.86, behavior: "smooth" });
          return;
        }
      }
      step(delta);
    },
    [scrolling, step, view.height],
  );

  /** Vai ao próximo balão e, depois do último, à próxima página. */
  const guide = useCallback(
    (delta: -1 | 1) => {
      if (delta > 0) {
        // Um segundo toque durante a procura não espera: troca de página.
        const waiting = pending && spotAt >= balloonCount;
        if (!waiting && (pending || balloonAt + 1 < balloonCount)) setSpot({ page: sheet[0], at: balloonAt + 1 });
        else if (balloonCount > 0 || pending) step(1);
        else advance(1);
      } else if (spotAt >= 0 && (balloonAt >= 0 || pending)) setSpot({ page: sheet[0], at: Math.min(spotAt, balloonCount) - 1 });
      else {
        step(-1);
        const before = sheets[current - 1];
        if (before) setSpot({ page: before[0], at: Number.MAX_SAFE_INTEGER });
      }
    },
    [advance, balloonAt, balloonCount, current, pending, sheet, sheets, spotAt, step],
  );
  const move = guided ? guide : step;
  const balloonSize = BALLOON_SIZES.find(({ scale }) => scale === balloonScale)!.label;

  const toggleBalloons = useCallback(() => {
    setSpot(undefined);
    update(balloonMode ? { balloons: false } : { balloons: true, panels: false, ...(scrolling ? { mode: "page" as const } : {}) });
  }, [balloonMode, scrolling, update]);

  const togglePanels = useCallback(() => {
    setSpot(undefined);
    update(panelMode ? { panels: false } : { panels: true, balloons: false, ...(scrolling ? { mode: "page" as const } : {}) });
  }, [panelMode, scrolling, update]);

  const editBalloons = useCallback(() => {
    setPanel(null);
    setEditing(true);
  }, []);

  const changeZoom = useCallback((factor: number, point?: { x: number; y: number }) => {
    const element = stage.current;
    const before = element && {
      x: (element.scrollLeft + (point?.x ?? element.clientWidth / 2)) / element.scrollWidth,
      y: (element.scrollTop + (point?.y ?? element.clientHeight / 2)) / element.scrollHeight,
    };
    setZoom((value) => clampZoom(Math.abs(value * factor - 1) < 0.04 ? 1 : value * factor));
    if (!element || !before) return;
    requestAnimationFrame(() => {
      element.scrollLeft = before.x * element.scrollWidth - (point?.x ?? element.clientWidth / 2);
      element.scrollTop = before.y * element.scrollHeight - (point?.y ?? element.clientHeight / 2);
    });
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || isTyping(event) || activatesControl(event)) return;
      if (event.target instanceof HTMLInputElement && event.key.startsWith("Arrow")) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (event.ctrlKey || event.metaKey) {
        if (key === "=" || key === "+") changeZoom(1.2);
        else if (key === "-") changeZoom(1 / 1.2);
        else if (key === "0") setZoom(1);
        else return;
        event.preventDefault();
        return;
      }
      if (event.altKey) return;
      const actions: Record<string, () => void> = {
        ArrowRight: () => move(manga ? -1 : 1),
        ArrowLeft: () => move(manga ? 1 : -1),
        ArrowDown: () => (scrolling ? scroller.current?.scrollBy(120) : guided ? guide(1) : advance(1)),
        ArrowUp: () => (scrolling ? scroller.current?.scrollBy(-120) : guided ? guide(-1) : advance(-1)),
        PageDown: () => advance(1),
        PageUp: () => advance(-1),
        " ": () => (guided ? guide : advance)(event.shiftKey ? -1 : 1),
        Home: () => jump(0),
        End: () => jump(source.count - 1),
        "+": () => changeZoom(1.2),
        "=": () => changeZoom(1.2),
        "-": () => changeZoom(1 / 1.2),
        "0": () => setZoom(1),
        f: toggleFullscreen,
        F11: toggleFullscreen,
        w: () => update({ fit: fit === "width" ? "page" : "width" }),
        d: () => update({ spread: double ? "off" : "on" }),
        o: () => update({ coverAlone: !coverAlone }),
        m: () => update({ mode: manga ? "page" : "manga" }),
        r: () => update({ mode: scrolling ? "page" : "scroll" }),
        p: () => setPanel("pages"),
        g: () => {
          chrome.show();
          requestAnimationFrame(() => pageField.current?.focus());
        },
        h: chrome.toggle,
        ...(scrolling ? { a: () => setAutoScroll((value) => !value) } : {}),
        ...(canGuide ? { l: toggleBalloons } : {}),
        q: togglePanels,
        ...(balloonMode ? { c: editBalloons } : {}),
        ...(shownBalloon ? { Escape: () => setSpot(undefined) } : {}),
        "?": () => setPanel("help"),
      };
      const action = actions[key];
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    advance, canGuide, changeZoom, chrome, coverAlone, double, editBalloons, fit, guide, guided, jump, manga, move,
    balloonMode, scrolling, shownBalloon, source, toggleBalloons, togglePanels, toggleFullscreen, update,
  ]);

  // A roda do mouse rola a página ampliada, troca de página no limite e amplia com Ctrl.
  const wheel = useRef({ total: 0, turnedAt: 0, scrolledAt: 0 });
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    function onWheel(event: WheelEvent) {
      const target = stage.current;
      if (event.ctrlKey) {
        event.preventDefault();
        const bounds = element!.getBoundingClientRect();
        changeZoom(Math.exp(-event.deltaY * 0.0022), {
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
        });
        return;
      }
      if (scrolling || !target) return;
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : 0;
      if (!delta) return;
      const state = wheel.current;
      const now = performance.now();
      const room =
        delta > 0
          ? target.scrollHeight - target.clientHeight - target.scrollTop
          : target.scrollTop;
      if (room > 2 && !guided) {
        state.scrolledAt = now;
        state.total = 0;
        return;
      }
      event.preventDefault();
      // A inércia que terminou de rolar esta página não deve virar a próxima.
      if (now - state.scrolledAt < 220) {
        state.scrolledAt = now;
        return;
      }
      if (now - state.turnedAt < 260) return;
      state.total = Math.sign(state.total) === Math.sign(delta) ? state.total + delta : delta;
      if (Math.abs(state.total) < 50) return;
      state.total = 0;
      state.turnedAt = now;
      move(delta > 0 ? 1 : -1);
    }
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [changeZoom, guided, move, scrolling]);

  // O texto do PDF só recebe seleção fora dos modos guiados, em que todo clique avança.
  const [texts, setTexts] = useState(0);
  const onText = useCallback(() => setTexts((count) => count + 1), []);
  const selectable = guided ? undefined : onText;
  const notes = useReadingNotes({
    work,
    format,
    root: frame,
    attribute: "data-text-page",
    spaced: true,
    revision: texts,
    section: page,
    where: (section) => `Página ${section + 1}`,
    onOpen: ({ section }) => jump(section),
    mapSources: () => {
      const pages = scrolling ? [page] : manga ? [...sheet].reverse() : sheet;
      const single = (index: number) => ({ label: `Salvar a página ${index + 1}`, from: `Página ${index + 1}`, load: () => capturePages(source, [index]) });
      return {
        captures: [
          ...pages.map(single),
          ...(pages.length > 1 ? [{ label: "Salvar as duas juntas", from: `Páginas ${sheet[0] + 1} e ${sheet[1] + 1}`, load: () => capturePages(source, pages) }] : []),
        ],
      };
    },
  });
  /** O ponteiro está sobre uma linha de texto do PDF: arrastar seleciona em vez de mover a página. */
  const overText = (event: React.MouseEvent) => event.target instanceof Element && event.target.closest(".pdf-text span") !== null;

  // Arrastar move a página ampliada; em telas de toque, deslizar troca de página.
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean }>(undefined);
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    pinch.handlePointerDown(event);
    drag.current = undefined;
    if (event.button !== 0 || (event.pointerType === "mouse" && overText(event))) return;
    const element = event.currentTarget;
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
      moved: false,
    };
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    pinch.handlePointerMove(event);
    const start = drag.current;
    if (!start || event.buttons === 0) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (Math.abs(x) + Math.abs(y) > 6) start.moved = true;
    if (event.pointerType !== "mouse" || !start.moved) return;
    event.currentTarget.scrollLeft = start.left - x;
    event.currentTarget.scrollTop = start.top - y;
  }
  function onClick(event: React.MouseEvent<HTMLDivElement>) {
    const start = drag.current;
    drag.current = undefined;
    if (pinch.consumePinchClick()) return;
    const element = event.currentTarget;
    if (start?.moved) {
      const x = event.clientX - start.x;
      if (zoom <= 1 && element.scrollWidth <= element.clientWidth + 2 && Math.abs(x) > 60) {
        step(x < 0 === manga ? -1 : 1);
      }
      return;
    }
    if (!guided && notes.tap(event.clientX, event.clientY)) return;
    const bounds = element.getBoundingClientRect();
    const position = (event.clientX - bounds.left) / element.clientWidth;
    if (zones.shown) zones.hide();
    if (guided) {
      // Quase toda a tela avança; o lado de onde se vem volta, e o topo mostra os controles.
      if (event.clientY - bounds.top < element.clientHeight * 0.1) chrome.toggle();
      else guide((manga ? position > 0.75 : position < 0.25) ? -1 : 1);
      return;
    }
    const action = tapAction(position, (event.clientY - bounds.top) / element.clientHeight, tapLayout, tapInverted, manga);
    if (action === "menu") chrome.toggle();
    else step(action);
  }

  const pageLabel = scrolling || sheet.length === 1 ? String(page + 1) : `${sheet[0] + 1}–${sheet[sheet.length - 1] + 1}`;
  const closePanel = useCallback(() => setPanel(null), []);
  const progress: ProgressFacts = {
    position: lastVisible + 1,
    total: source.count,
    percent: percentAt(lastVisible, source.count),
    time: remaining?.time,
    unit: "página",
  };

  function submitPage() {
    const value = Number.parseInt(pageInput ?? "", 10);
    setPageInput(undefined);
    if (Number.isFinite(value)) jump(value - 1);
  }

  const modes: { value: ReadingMode; label: string; icon: typeof BookOpen }[] = [
    { value: "page", label: "Páginas", icon: BookOpen },
    { value: "manga", label: "Mangá", icon: Undo2 },
    { value: "scroll", label: "Rolagem", icon: ScrollText },
  ];

  return (
    <div
      ref={frame}
      style={{ background: backdrops[backdrop], right: notes.dock }}
      className={`absolute inset-0 overflow-hidden ${chrome.cursorHidden ? "cursor-none" : ""}`}
    >
      {scrolling ? (
        <ScrollPages
          ref={scroller}
          source={source}
          page={page}
          view={view}
          columnWidth={Math.max(280, view.width * (view.width < 768 ? 1 : scrollWidth / 100)) * zoom}
          onPage={(next, end) => {
            setPage(next);
            setAtEnd(end);
          }}
          onText={selectable}
          onTap={(event) => {
            if (!notes.tap(event.clientX, event.clientY)) chrome.toggle();
          }}
          end={endOfScroll}
        />
      ) : (
        <div
          ref={stage}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={pinch.handlePointerUp}
          onPointerCancel={pinch.handlePointerCancel}
          onClick={onClick}
          onDoubleClick={(event) => {
            // Toques rápidos percorrem os balões.
            if (guided || overText(event)) return;
            const { left, top, width } = event.currentTarget.getBoundingClientRect();
            const position = (event.clientX - left) / width;
            if (position < 0.3 || position > 0.7) return;
            changeZoom(zoom > 1 ? 1 / zoom : 2, { x: event.clientX - left, y: event.clientY - top });
          }}
          style={{ touchAction: zoom > 1 || fit === "width" ? "pan-x pan-y" : "none" }}
          className={`size-full overflow-auto ${zoom > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
        >
          <div className="grid min-h-full w-max min-w-full place-items-center">
            <div
              key={current}
              ref={sheetNode}
              style={
                {
                  "--turn": direction * (manga ? -1 : 1),
                  transform: pinch.previewScale === 1 ? undefined : `scale(${pinch.previewScale})`,
                } as React.CSSProperties
              }
              className={`relative flex ${manga ? "flex-row-reverse" : ""} ${turn === "none" || turn === "flip" ? "" : `turn-${turn}`}`}
            >
              {sheet.map((index, position) => (
                <PageView key={index} source={source} index={index} size={measured[position]} crop={cropping ? cropOf(index) : undefined} onText={selectable} />
              ))}
              {settings.spine && sheet.length === 2 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-12 -translate-x-1/2 bg-[linear-gradient(90deg,transparent,rgb(0_0_0/0.22)_40%,rgb(0_0_0/0.42)_50%,rgb(0_0_0/0.22)_60%,transparent)]"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {dim > 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] bg-black" style={{ opacity: dim }} />}
      {zones.shown && !scrolling && !guided && <TapZonesPreview layout={tapLayout} inverted={tapInverted} rtl={manga} />}

      {shownBalloon && (
        <BalloonOverlay
          frame={frame}
          stage={stage}
          page={shownBalloon.index}
          balloon={shownBalloon.balloon}
          scale={panelMode ? 20 : balloonScale}
          view={view}
          size={measured[sheet.indexOf(shownBalloon.index)]}
          clearBars={panel === "balloons"}
          shade={balloonShade}
          look={panelMode ? "blur" : settings.balloonLook}
        />
      )}
      {guided && (finder.failed || (spotAt >= 0 && !shownBalloon)) && (
        <p
          role="status"
          className="enter pointer-events-none absolute bottom-20 left-1/2 z-10 -translate-x-1/2 rounded-full bg-raised px-4 py-2 text-[13px] font-semibold text-soft shadow-lg shadow-black/25"
        >
          {panelMode
            ? finder.failed
              ? "Não foi possível procurar os quadros"
              : pending
                ? "Procurando os quadros…"
                : "Esta página é um quadro só"
            : finder.failed
              ? "Não foi possível procurar os balões"
              : pending
                ? "Procurando os balões…"
                : "Nenhum balão nesta página"}
        </p>
      )}

      <p aria-live="polite" className="sr-only">
        Página {pageLabel} de {source.count}
        {shownBalloon && `, ${panelMode ? "quadro" : "balão"} ${balloonAt + 1} de ${balloonCount}`}
      </p>

      <ReaderBars
        chrome={chrome}
        docked={notes.dock > 0}
        title={title}
        subtitle={subtitle}
        onBack={onBack}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        tools={
          <>
            <Segmented label="Modo de leitura" value={mode} options={modes} onChange={(value) => update({ mode: value })} className="mr-1" />
            <IconButton label="Quadro a quadro" hint="Q" icon={Frame} pressed={panelMode} onClick={togglePanels} className="mr-1" />
            {canGuide && (
              <span className={`mr-1 inline-flex items-center rounded-lg ${balloonMode ? "bg-tint" : ""}`}>
                <IconButton label="Modo balões" hint="L" icon={MessageCircle} pressed={balloonMode} onClick={toggleBalloons} />
                {balloonMode && (
                  <button
                    type="button"
                    title="Escolher o tamanho dos balões"
                    aria-expanded={panel === "balloons"}
                    onClick={() => setPanel(panel === "balloons" ? null : "balloons")}
                    className="inline-flex h-9 items-center gap-1 rounded-lg pr-2 pl-1 text-xs font-semibold whitespace-nowrap text-accent-text hover:bg-hover"
                  >
                    Balão {balloonSize.toLowerCase()}
                    <ChevronDown aria-hidden="true" size={14} />
                  </button>
                )}
              </span>
            )}
            {scrolling && (
              <IconButton
                label={scrollingOn ? "Pausar a rolagem automática" : "Rolagem automática"}
                hint="A"
                icon={scrollingOn ? Pause : Play}
                pressed={scrollingOn}
                onClick={() => setAutoScroll(!scrollingOn)}
              />
            )}
            <IconButton label="Diminuir" hint="−" icon={ZoomOut} disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom(1 / 1.2)} />
            <button
              type="button"
              title="Voltar a 100% (0)"
              onClick={() => setZoom(1)}
              className="min-w-12 rounded-md py-1 text-xs font-semibold text-soft tabular-nums hover:bg-hover"
            >
              {Math.round(zoom * 100)}%
            </button>
            <IconButton label="Ampliar" hint="+" icon={ZoomIn} disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom(1.2)} />
            {notes.buttons}
            <IconButton label="Ver todas as páginas" hint="P" icon={Grid2x2} onClick={() => setPanel("pages")} />
            <IconButton
              label="Exibição"
              icon={SlidersHorizontal}
              pressed={panel === "display"}
              onClick={() => setPanel(panel === "display" ? null : "display")}
            />
          </>
        }
        footer={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="flex items-center gap-1.5 text-sm font-semibold tabular-nums">
              <IconButton label={manga ? "Próxima página" : "Página anterior"} icon={ChevronLeft} onClick={() => step(manga ? 1 : -1)} />
              <input
                ref={pageField}
                aria-label="Ir para a página"
                inputMode="numeric"
                value={pageInput ?? pageLabel}
                onFocus={(event) => {
                  setPageInput(String(page + 1));
                  const field = event.currentTarget;
                  requestAnimationFrame(() => field.select());
                }}
                onChange={(event) => setPageInput(event.target.value.replace(/\D/g, ""))}
                onBlur={() => setPageInput(undefined)}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === "Enter") submitPage();
                  if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
                }}
                className="h-8 w-20 rounded-md border border-control/60 bg-canvas text-center text-ink"
              />
              <span className="text-mute">de {source.count}</span>
              <IconButton label={manga ? "Página anterior" : "Próxima página"} icon={ChevronRight} onClick={() => step(manga ? -1 : 1)} />
            </div>
            <PageSlider source={source} page={page} reversed={manga} onGo={jump} />
            <div className="flex items-center gap-3 text-xs text-mute">
              {status}
              <ProgressChip facts={progress} view={settings.progressView} basis={remaining?.basis} onView={(progressView) => update({ progressView })} />
              {editions}
            </div>
          </div>
        }
      />

      {notes.layer}
      {panel === "display" && (
        <ReaderPanel label="Opções de exibição" chrome={chrome} onClose={closePanel}>
          {scrolling ? (
            <PanelSection label="Leitura">
              <PanelGroup label={`Largura da coluna: ${scrollWidth}%`}>
                <input
                  type="range"
                  min={30}
                  max={100}
                  step={5}
                  value={scrollWidth}
                  aria-label="Largura da coluna"
                  onChange={(event) => update({ scrollWidth: Number(event.target.value) })}
                  className="w-full accent-accent"
                />
              </PanelGroup>
              <ScrollSpeedOption settings={settings} update={update} />
            </PanelSection>
          ) : (
            <>
              <PanelSection label="Leitura">
                <PanelGroup label="Ajuste da página">
                  <Segmented
                    label="Ajuste da página"
                    className="w-full"
                    value={fit}
                    onChange={(value) => update({ fit: value })}
                    options={[
                      { value: "page", label: "Inteira", icon: RectangleVertical },
                      { value: "width", label: "Largura", icon: MoveHorizontal },
                      { value: "height", label: "Altura" },
                      { value: "original", label: "Original" },
                    ]}
                  />
                  <p className="mt-1.5 text-xs leading-snug text-mute">
                    {
                      {
                        page: "A página cabe inteira na tela.",
                        width: "A página ocupa a largura e você rola para baixo.",
                        height: "A página ocupa a altura; páginas largas rolam para o lado.",
                        original: "O tamanho do arquivo, sem ampliar nem reduzir.",
                      }[fit]
                    }
                  </p>
                </PanelGroup>
                <PanelGroup label="Folha dupla">
                  <Segmented
                    label="Folha dupla"
                    className="w-full"
                    value={spread}
                    onChange={(value) => update({ spread: value })}
                    options={[
                      { value: "auto", label: "Automática" },
                      { value: "on", label: "Sempre" },
                      { value: "off", label: "Nunca" },
                    ]}
                  />
                  <p className="mt-1.5 text-xs leading-snug text-mute">
                    Automática mostra duas páginas quando cabem sem diminuir a altura. Páginas largas ficam sempre inteiras.
                  </p>
                </PanelGroup>
                <PanelGroup label="Troca de página">
                  <Segmented
                    label="Troca de página"
                    className="w-full"
                    value={turn}
                    onChange={(value) => update({ turn: value })}
                    options={[
                      { value: "none", label: "Direta" },
                      { value: "fade", label: "Suave" },
                      { value: "slide", label: "Deslizar" },
                      { value: "flip", label: "Folhear" },
                    ]}
                  />
                  {turn === "flip" && (
                    <p className="mt-1.5 text-xs leading-snug text-mute">
                      A página gira presa à lombada. Na folha dupla, ela vira como num livro.
                    </p>
                  )}
                </PanelGroup>
                <Switch
                  label="Sombra de lombada"
                  detail="Uma sombra no meio da folha dupla, como numa revista aberta."
                  checked={settings.spine}
                  onChange={(value) => update({ spine: value })}
                />
                <Switch
                  label="Capa sozinha"
                  detail="Desligue se os pares de páginas aparecerem trocados."
                  checked={coverAlone}
                  onChange={(value) => update({ coverAlone: value })}
                />
                <Switch
                  label="Cortar bordas"
                  detail={
                    guided
                      ? "Fica pausado no modo balões e quadro a quadro."
                      : "Tira as margens brancas ou pretas da digitalização."
                  }
                  checked={settings.crop}
                  onChange={(value) => update({ crop: value })}
                />
              </PanelSection>
              {balloonMode && (
                <PanelSection label="Balão">
                  <BalloonLookOption settings={settings} update={update} />
                </PanelSection>
              )}
              {panelMode && (
                <PanelSection label="Quadro a quadro">
                  <Switch
                    label="Escurecer em volta"
                    detail="Deixa o resto da página na sombra enquanto o quadro aparece."
                    checked={balloonShade}
                    onChange={(value) => update({ balloonShade: value })}
                  />
                </PanelSection>
              )}
              <PanelSection label="Toques">
                <TouchOptions settings={settings} update={update} onPreview={zones.show} />
              </PanelSection>
            </>
          )}
          <PanelSection label="Tela">
            <PanelGroup label="Fundo">
              <Segmented
                label="Fundo"
                className="w-full"
                value={backdrop}
                onChange={(value) => update({ backdrop: value })}
                options={[
                  { value: "ink", label: "Nanquim" },
                  { value: "black", label: "Preto" },
                  { value: "paper", label: "Papel" },
                ]}
              />
            </PanelGroup>
            <DimOption settings={settings} update={update} />
          </PanelSection>
          <PanelSection label="Comportamento">
            <ProgressOption settings={settings} update={update} basis={remaining?.basis} />
            <ComfortOptions settings={settings} update={update} editions={inCollection} />
            <button
              type="button"
              onClick={() => setPanel("help")}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-soft hover:bg-hover"
            >
              <Keyboard aria-hidden="true" size={16} />
              Atalhos do teclado
            </button>
          </PanelSection>
        </ReaderPanel>
      )}
      {panel === "balloons" && balloonMode && (
        <ReaderPanel label="Balões" chrome={chrome} onClose={closePanel}>
          <PanelGroup label="Tamanho dos balões">
            <Segmented
              label="Tamanho dos balões"
              className="w-full"
              value={balloonSize}
              onChange={(value) => update({ balloonScale: BALLOON_SIZES.find(({ label }) => label === value)!.scale })}
              options={BALLOON_SIZES.map(({ label }) => ({ value: label, label }))}
            />
            <p className="mt-1.5 text-xs leading-snug text-mute">
              Quanto cada balão cresce quando chega a vez dele. A página continua do mesmo tamanho.
            </p>
          </PanelGroup>
          <BalloonLookOption settings={settings} update={update} />
          <button
            type="button"
            onClick={editBalloons}
            title="Corrigir balões (C)"
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-medium text-soft hover:bg-hover"
          >
            <ListOrdered aria-hidden="true" size={16} className="shrink-0" />
            Corrigir a ordem ou os balões desta página
          </button>
        </ReaderPanel>
      )}
      {editing && balloonMode && (
        <BalloonEditor
          source={source}
          sheet={sheet}
          initialPage={shownBalloon?.index ?? sheet[0]}
          rtl={manga}
          chrome={chrome}
          balloonsOf={finder.of}
          failed={finder.failed}
          isCorrected={(index) => corrections[index] !== undefined}
          onSave={(index, boxes) => {
            if (!saveBalloons(index, boxes)) notify({ text: "Sem espaço para guardar esta correção. Ela vale só até fechar a obra.", tone: "error" });
          }}
          onClose={() => {
            setSpot(undefined);
            setEditing(false);
          }}
        />
      )}
      {panel === "pages" && (
        <PageGrid
          source={source}
          page={page}
          onClose={closePanel}
          onPick={(index) => {
            setPanel(null);
            jump(index);
          }}
        />
      )}
      {panel === "help" && <ShortcutsDialog onClose={closePanel} />}
      {origin !== undefined && (
        <ReturnSpot
          label={`Voltar à pág. ${origin + 1}`}
          preview={<PageThumb source={source} index={origin} />}
          onReturn={() => {
            setOrigin(undefined);
            goTo(origin);
          }}
          onDismiss={() => setOrigin(undefined)}
        />
      )}
    </div>
  );
}
