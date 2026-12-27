import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Keyboard,
  MoveHorizontal,
  RectangleVertical,
  ScrollText,
  SlidersHorizontal,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

import { usePinchZoom } from "../hooks/usePinchZoom";
import { IconButton, Segmented, Switch } from "../ui/controls";
import { buildSheets, fitsDouble, measureSheet, pixelWidth, sheetOf, type ReadingMode } from "./layout";
import { PageGrid } from "./PageGrid";
import { PageSlider } from "./PageSlider";
import type { PageSource } from "./pageSource";
import { PageView } from "./PageView";
import { PanelGroup, ReaderBars, ReaderPanel } from "./ReaderChrome";
import type { ReaderSettings } from "./readerSettings";
import { ScrollPages, type ScrollPagesHandle } from "./ScrollPages";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { activatesControl, isTyping } from "./shortcuts";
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
  remaining: ReactNode;
  editions: ReactNode;
  endOfScroll: ReactNode;
}

export function FixedReader({
  source,
  initialPage,
  title,
  subtitle,
  settings,
  update,
  chrome,
  onBack,
  onPosition,
  onLeave,
  remaining,
  editions,
  endOfScroll,
}: FixedReaderProps) {
  const { mode, spread, coverAlone, fit, backdrop, turn, scrollWidth } = settings;
  const [page, setPage] = useState(initialPage);
  const [atEnd, setAtEnd] = useState(false);
  const [direction, setDirection] = useState<-1 | 1>(1);
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [panel, setPanel] = useState<"display" | "pages" | "help" | null>(null);
  const [pageInput, setPageInput] = useState<string>();
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scroller = useRef<ScrollPagesHandle>(null);
  const pageField = useRef<HTMLInputElement>(null);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
  const pinch = usePinchZoom(zoom, setZoom, 1, MAX_ZOOM);
  const scrolling = mode === "scroll";
  const manga = mode === "manga";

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
  const measured = measureSheet(
    sheet.map((index) => source.sizes[index]),
    view,
    fit,
    zoom,
  );
  const lastVisible = scrolling ? (atEnd ? source.count - 1 : page) : sheet[sheet.length - 1];

  useEffect(() => onPosition(page, lastVisible), [lastVisible, onPosition, page]);

  // Deixa prontas a próxima folha e a anterior.
  const pageWidth = measured[0].width;
  useEffect(() => {
    if (scrolling) return;
    const timer = window.setTimeout(() => {
      for (const index of [sheets[current + 1], sheets[current - 1], sheets[current + 2]].flatMap((item) => item ?? [])) {
        if (source.image) void source.image(index).catch(() => {});
        else {
          const [size] = measureSheet([source.sizes[index]], view, fit, zoom);
          void source.canvas?.(index, pixelWidth(double ? pageWidth : size.width)).catch(() => {});
        }
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [current, double, fit, pageWidth, scrolling, sheets, source, view, zoom]);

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

  const step = useCallback(
    (delta: -1 | 1) => {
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
        ArrowRight: () => step(manga ? -1 : 1),
        ArrowLeft: () => step(manga ? 1 : -1),
        ArrowDown: () => (scrolling ? scroller.current?.scrollBy(120) : advance(1)),
        ArrowUp: () => (scrolling ? scroller.current?.scrollBy(-120) : advance(-1)),
        PageDown: () => advance(1),
        PageUp: () => advance(-1),
        " ": () => advance(event.shiftKey ? -1 : 1),
        Home: () => goTo(0),
        End: () => goTo(source.count - 1),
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
        "?": () => setPanel("help"),
      };
      const action = actions[key];
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [advance, changeZoom, chrome, coverAlone, double, fit, goTo, manga, scrolling, source, step, toggleFullscreen, update]);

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
      if (room > 2) {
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
      step(delta > 0 ? 1 : -1);
    }
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [changeZoom, scrolling, step]);

  // Arrastar move a página ampliada; em telas de toque, deslizar troca de página.
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean }>(undefined);
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    pinch.handlePointerDown(event);
    if (event.button !== 0) return;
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
    const position = (event.clientX - element.getBoundingClientRect().left) / element.clientWidth;
    if (position < 0.3) step(manga ? 1 : -1);
    else if (position > 0.7) step(manga ? -1 : 1);
    else chrome.toggle();
  }

  const pageLabel = scrolling || sheet.length === 1 ? String(page + 1) : `${sheet[0] + 1}–${sheet[sheet.length - 1] + 1}`;
  const closePanel = useCallback(() => setPanel(null), []);

  function submitPage() {
    const value = Number.parseInt(pageInput ?? "", 10);
    setPageInput(undefined);
    if (Number.isFinite(value)) goTo(value - 1);
  }

  const modes: { value: ReadingMode; label: string; icon: typeof BookOpen }[] = [
    { value: "page", label: "Páginas", icon: BookOpen },
    { value: "manga", label: "Mangá", icon: Undo2 },
    { value: "scroll", label: "Rolagem", icon: ScrollText },
  ];

  return (
    <div
      ref={frame}
      style={{ background: backdrops[backdrop] }}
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
          onTap={chrome.toggle}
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
              style={
                {
                  "--turn": direction * (manga ? -1 : 1),
                  transform: pinch.previewScale === 1 ? undefined : `scale(${pinch.previewScale})`,
                } as React.CSSProperties
              }
              className={`flex ${manga ? "flex-row-reverse" : ""} ${turn === "none" ? "" : `turn-${turn}`}`}
            >
              {sheet.map((index, position) => (
                <PageView key={index} source={source} index={index} size={measured[position]} />
              ))}
            </div>
          </div>
        </div>
      )}

      <p aria-live="polite" className="sr-only">
        Página {pageLabel} de {source.count}
      </p>

      <ReaderBars
        chrome={chrome}
        title={title}
        subtitle={subtitle}
        onBack={onBack}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        tools={
          <>
            <Segmented label="Modo de leitura" value={mode} options={modes} onChange={(value) => update({ mode: value })} className="mr-1" />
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
            <PageSlider source={source} page={page} reversed={manga} onGo={goTo} />
            <div className="flex items-center gap-3 text-xs text-mute">
              {remaining}
              {editions}
            </div>
          </div>
        }
      />

      {panel === "display" && (
        <ReaderPanel label="Opções de exibição" chrome={chrome} onClose={closePanel}>
          {scrolling ? (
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
          ) : (
            <>
              <PanelGroup label="Ajuste da página">
                <Segmented
                  label="Ajuste da página"
                  className="w-full"
                  value={fit}
                  onChange={(value) => update({ fit: value })}
                  options={[
                    { value: "page", label: "Inteira", icon: RectangleVertical },
                    { value: "width", label: "Largura", icon: MoveHorizontal },
                  ]}
                />
              </PanelGroup>
              <PanelGroup label="Página dupla">
                <Segmented
                  label="Página dupla"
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
              <Switch
                label="Capa sozinha"
                detail="Desligue se os pares de páginas aparecerem trocados."
                checked={coverAlone}
                onChange={(value) => update({ coverAlone: value })}
              />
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
                  ]}
                />
              </PanelGroup>
            </>
          )}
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
          <button
            type="button"
            onClick={() => setPanel("help")}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-soft hover:bg-hover"
          >
            <Keyboard aria-hidden="true" size={16} />
            Atalhos do teclado
          </button>
        </ReaderPanel>
      )}
      {panel === "pages" && (
        <PageGrid
          source={source}
          page={page}
          onClose={closePanel}
          onPick={(index) => {
            setPanel(null);
            goTo(index);
          }}
        />
      )}
      {panel === "help" && <ShortcutsDialog onClose={closePanel} />}
    </div>
  );
}
