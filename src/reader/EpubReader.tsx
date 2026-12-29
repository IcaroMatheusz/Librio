import {
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AArrowDown, AArrowUp, BookOpen, ChevronLeft, ChevronRight, Map as MapIcon, Pause, Play, ScrollText, SlidersHorizontal, Undo2, Zap } from "lucide-react";
import { chapterShare, type ProgressFacts } from "@shared/progressViews";
import {
  isReadingAlign,
  isReadingMargin,
  isReadingTheme,
  readingThemeLabels,
  readingThemeList,
  readingThemes,
  type ReadingAlign,
  type ReadingMargin,
  type ReadingTheme,
} from "@shared/readingThemes";
import { tapAction } from "@shared/tapZones";

import type { EpubContentNode, EpubDocument } from "../services/epubReaderService";
import { useReadingNotes } from "../notebook/useReadingNotes";
import { Button, IconButton, Segmented, Select } from "../ui/controls";
import { useAppTheme } from "../ui/theme";
import { firstVisibleWord, wordRect, wordsOf } from "./epubText";
import { BookMap } from "./BookMap";
import { ChapterSlider } from "./ChapterSlider";
import { ProgressChip } from "./ProgressChip";
import { PanelGroup, ReaderBars, ReaderPanel } from "./ReaderChrome";
import { ComfortOptions, DimOption, ScrollSpeedOption, TouchOptions } from "./ReaderOptions";
import type { ReaderSettings } from "./readerSettings";
import { ReturnSpot } from "./ReturnSpot";
import { RsvpOverlay } from "./RsvpOverlay";
import { activatesControl, isTyping } from "./shortcuts";
import { TapZonesPreview } from "./TapZones";
import { useAutoScroll } from "./useAutoScroll";
import { useZonePreview } from "./useZonePreview";
import { useFullscreen } from "./useFullscreen";
import type { ReaderChrome } from "./useReaderChrome";

const GAP = 64;
const FONT_KEY = "librio-reader-font-size";
const STYLE_KEY = "librio:epub-style:v1";

type Family = "serif" | "sans";
type Leading = "compact" | "normal" | "wide";
interface TextStyle {
  family: Family;
  leading: Leading;
  columns: "auto" | "one";
  theme: ReadingTheme;
  margin: ReadingMargin;
  align: ReadingAlign;
}
const leadings: Record<Leading, number> = { compact: 1.5, normal: 1.75, wide: 2.05 };
/** Largura máxima do texto, em pixels, com uma e com duas colunas. Margem larga é coluna estreita. */
const widths: Record<ReadingMargin, [number, number]> = { small: [860, 1400], normal: [700, 1240], large: [560, 1040] };
const scrollWidths: Record<ReadingMargin, string> = { small: "54rem", normal: "44rem", large: "36rem" };
const DEFAULT_FONT = 19;
const defaultStyle: TextStyle = { family: "serif", leading: "normal", columns: "auto", theme: "app", margin: "normal", align: "start" };

function loadStyle(): TextStyle {
  let saved: Partial<TextStyle> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(STYLE_KEY) ?? "{}") as Partial<TextStyle>) ?? {};
  } catch {
    // Preferência ilegível: usa o padrão.
  }
  return {
    family: saved.family === "sans" ? "sans" : "serif",
    leading: saved.leading && saved.leading in leadings ? saved.leading : "normal",
    columns: saved.columns === "one" ? "one" : "auto",
    theme: isReadingTheme(saved.theme) ? saved.theme : "app",
    margin: isReadingMargin(saved.margin) ? saved.margin : "normal",
    align: isReadingAlign(saved.align) ? saved.align : "start",
  };
}

function loadFontSize(): number {
  const size = Number(localStorage.getItem(FONT_KEY));
  return size >= 14 && size <= 32 ? size : DEFAULT_FONT;
}

function renderContent(nodes: EpubContentNode[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "img") {
      return node.src ? <img key={index} src={node.src} alt={node.alt ?? ""} /> : null;
    }
    if (node.type === "br" || node.type === "hr") return createElement(node.type, { key: index });
    return createElement(node.type, { key: index }, node.text ?? renderContent(node.children ?? []));
  });
}

export interface EpubPosition {
  word: number;
  percent: number;
  final: boolean;
}

interface EpubReaderProps {
  book: EpubDocument;
  /** Identidade da obra, para as anotações. */
  work: string;
  /** Passagem pedida ao abrir; a posição salva fica guardada para voltar. */
  initialPlace?: { section: number; word: number };
  initialWord: number | undefined;
  initialPercent: number;
  title: string;
  settings: ReaderSettings;
  update: (change: Partial<ReaderSettings>) => void;
  chrome: ReaderChrome;
  onBack: () => void;
  onPosition: (position: EpubPosition) => void;
  onLeave: (direction: -1 | 1) => void;
  /** Avisos como "Salvo aqui", ao lado do progresso. */
  status: ReactNode;
  remaining?: { time: string; basis: string; seconds: number };
  editions: ReactNode;
  inCollection: boolean;
  /** Cor de fundo do tema de leitura, para a moldura da janela acompanhar. */
  onBackground?: (color: string | undefined) => void;
}

export function EpubReader({
  book,
  work,
  initialPlace,
  initialWord,
  initialPercent,
  title,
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
  onBackground,
}: EpubReaderProps) {
  const { mode, tapLayout, tapInverted, dim } = settings;
  const onMode = (next: ReaderSettings["mode"]) => update({ mode: next });
  const chapterWords = useMemo(() => book.chapters.map(({ content }) => wordsOf(content)), [book]);
  const { starts, total } = useMemo(() => {
    const starts: number[] = [];
    let total = 0;
    for (const words of chapterWords) {
      starts.push(total);
      total += words.length;
    }
    return { starts, total };
  }, [chapterWords]);

  const chapterAt = useCallback(
    (word: number) => Math.max(0, starts.findLastIndex((start, index) => start <= word && (chapterWords[index].length > 0 || start < word))),
    [chapterWords, starts],
  );
  const [saved] = useState(() => {
    const place = initialWord ?? Math.round((Math.min(99.9, initialPercent) / 100) * total);
    return Math.max(0, Math.min(Math.max(0, total - 1), place));
  });
  const asked = initialPlace && initialPlace.section < starts.length;
  const [word, setWord] = useState(() =>
    asked ? Math.min(Math.max(0, total - 1), starts[initialPlace.section] + initialPlace.word) : saved,
  );
  const [chapter, setChapter] = useState(() => chapterAt(word));
  const [screen, setScreen] = useState({ index: 0, count: 1 });
  const [fontSize, setFontSize] = useState(loadFontSize);
  const [style, setStyle] = useState(loadStyle);
  const [view, setView] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [panel, setPanel] = useState(false);
  const [map, setMap] = useState(false);
  const [rsvp, setRsvp] = useState<false | "paused" | "playing">(false);
  const [atEnd, setAtEnd] = useState(false);
  /** Palavra de onde um salto saiu, para voltar a ela. */
  const [origin, setOrigin] = useState(asked && saved > 0 && saved !== word ? saved : undefined);
  const [autoScroll, setAutoScroll] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  /** Palavra (ou borda) que deve continuar na tela no próximo reposicionamento. */
  const anchor = useRef<number | "end">(word - starts[chapter]);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen();
  const { theme, setTheme } = useAppTheme();
  const scrolling = mode === "scroll";
  const reversed = mode === "manga";
  const zones = useZonePreview(tapLayout, tapInverted, reversed);
  const scrollingOn = autoScroll && scrolling && !rsvp;
  useAutoScroll(() => viewport.current, settings.scrollSpeed, scrollingOn, () => {
    setAutoScroll(false);
    onLeave(1);
  });

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setView({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const columns = style.columns === "auto" && view.width >= 1040 && view.width > view.height ? 2 : 1;
  const textWidth = Math.floor(Math.min(view.width - (view.width < 640 ? 40 : 128), widths[style.margin][columns === 2 ? 1 : 0]));
  const pageStep = textWidth + GAP;
  const articleOf = (index: number) => viewport.current?.querySelector(`[data-chapter="${index}"]`) ?? undefined;

  const settle = useCallback(
    (index: number, count: number) => {
      const element = viewport.current;
      const article = element?.querySelector(`[data-chapter="${chapter}"]`);
      if (!element || !article) return;
      const { left } = element.getBoundingClientRect();
      const local = firstVisibleWord(article, (rect) => rect.right > left + 2);
      if (anchor.current === "end") anchor.current = local;
      setScreen({ index, count });
      setWord(starts[chapter] + local);
      setAtEnd(index >= count - 1 && chapter === book.chapters.length - 1);
      return local;
    },
    [book, chapter, starts],
  );

  /** Recalcula as telas e devolve a palavra âncora à vista. */
  const relayout = useCallback(() => {
    const element = viewport.current;
    const article = element?.querySelector(`[data-chapter="${chapter}"]`);
    if (!element || !article) return;
    if (scrolling) {
      const rect = wordRect(article, anchor.current === "end" ? Number.MAX_SAFE_INTEGER : anchor.current);
      const top = (anchor.current === 0 ? article.getBoundingClientRect() : (rect ?? article.getBoundingClientRect())).top;
      element.scrollTop += top - element.getBoundingClientRect().top - view.height * 0.18;
      return;
    }
    const count = Math.max(1, Math.round((element.scrollWidth + GAP) / pageStep));
    let index = count - 1;
    if (anchor.current !== "end") {
      const rect = anchor.current > 0 ? wordRect(article, anchor.current) : undefined;
      const offset = rect ? rect.left - element.getBoundingClientRect().left + element.scrollLeft : 0;
      index = Math.max(0, Math.min(count - 1, Math.floor((offset + 1) / pageStep)));
    }
    element.scrollLeft = index * pageStep;
    settle(index, count);
  }, [chapter, pageStep, scrolling, settle, view.height]);

  useLayoutEffect(() => {
    relayout();
  }, [relayout, fontSize, style, view.height]);

  // Imagens e fontes chegam depois do texto e mudam a paginação.
  useEffect(() => {
    let active = true;
    void document.fonts.ready.then(() => active && relayout());
    return () => {
      active = false;
    };
  }, [relayout]);

  const percent = atEnd ? 100 : total > 0 ? Math.min(99, Math.floor((word / total) * 100)) : 0;
  useEffect(() => onPosition({ word, percent, final: atEnd }), [atEnd, onPosition, percent, word]);

  const openChapter = useCallback(
    (index: number, at: number | "end" = 0) => {
      anchor.current = at;
      if (scrolling || index === chapter) {
        setChapter(index);
        const article = viewport.current?.querySelector(`[data-chapter="${index}"]`);
        if (index === chapter) relayout();
        else article?.scrollIntoView();
        return;
      }
      setChapter(index);
    },
    [chapter, relayout, scrolling],
  );

  const turn = useCallback(
    (delta: -1 | 1) => {
      const element = viewport.current;
      if (!element) return;
      if (scrolling) {
        if (delta > 0 && element.scrollTop + element.clientHeight >= element.scrollHeight - 4) onLeave(1);
        else element.scrollBy({ top: delta * element.clientHeight * 0.84, behavior: "smooth" });
        return;
      }
      const next = screen.index + delta;
      if (next >= 0 && next < screen.count) {
        element.scrollLeft = next * pageStep;
        const local = settle(next, screen.count);
        if (local !== undefined) anchor.current = local;
        return;
      }
      const target = chapter + delta;
      if (target < 0 || target >= book.chapters.length) onLeave(delta);
      else openChapter(target, delta > 0 ? 0 : "end");
    },
    [book, chapter, onLeave, openChapter, pageStep, screen, scrolling, settle],
  );

  // Na rolagem, a posição é medida quando o movimento termina.
  const scrollTimer = useRef(0);
  function onScroll() {
    if (!scrolling) return;
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => {
      const element = viewport.current;
      if (!element) return;
      const line = element.getBoundingClientRect().top + element.clientHeight * 0.18;
      const articles = [...element.querySelectorAll<HTMLElement>("[data-chapter]")];
      const active = articles.find((article) => article.getBoundingClientRect().bottom > line) ?? articles.at(-1);
      if (!active) return;
      const index = Number(active.dataset.chapter);
      const local = firstVisibleWord(active, (rect) => rect.bottom > line);
      anchor.current = local;
      setChapter(index);
      setWord(starts[index] + local);
      setAtEnd(element.scrollTop + element.clientHeight >= element.scrollHeight - 4);
    }, 120);
  }
  useEffect(() => () => window.clearTimeout(scrollTimer.current), []);

  const changeFont = useCallback((delta: number) => {
    setFontSize((size) => {
      const next = Math.max(14, Math.min(32, size + delta));
      localStorage.setItem(FONT_KEY, String(next));
      return next;
    });
  }, []);
  function changeStyle(change: Partial<TextStyle>) {
    const next = { ...style, ...change };
    setStyle(next);
    localStorage.setItem(STYLE_KEY, JSON.stringify(next));
  }
  function restoreStyle() {
    changeStyle(defaultStyle);
    setFontSize(DEFAULT_FONT);
    localStorage.setItem(FONT_KEY, String(DEFAULT_FONT));
  }
  const palette = style.theme === "app" ? undefined : readingThemes[style.theme];
  useEffect(() => onBackground?.(palette?.background), [onBackground, palette]);
  // O tema muda só a página do livro; as barras continuam com as cores do app.
  const pageColors = palette && ({
    background: palette.background,
    "--l-soft": palette.text,
    "--l-ink": palette.heading,
    "--l-mute": palette.muted,
  } as React.CSSProperties);

  useEffect(() => {
    if (rsvp) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || isTyping(event) || activatesControl(event) || event.altKey) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if ((event.ctrlKey || event.metaKey) && !["+", "=", "-"].includes(key)) return;
      const actions: Record<string, () => void> = {
        ArrowRight: () => turn(reversed ? -1 : 1),
        ArrowLeft: () => turn(reversed ? 1 : -1),
        PageDown: () => turn(1),
        PageUp: () => turn(-1),
        " ": () => turn(event.shiftKey ? -1 : 1),
        "+": () => changeFont(1),
        "=": () => changeFont(1),
        "-": () => changeFont(-1),
        f: toggleFullscreen,
        F11: toggleFullscreen,
        h: chrome.toggle,
        v: () => setRsvp("paused"),
        ...(scrolling ? { a: () => setAutoScroll((value) => !value) } : {}),
      };
      const action = actions[key];
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [changeFont, chrome.toggle, reversed, rsvp, scrolling, toggleFullscreen, turn]);

  /** Saltos pelo sumário ou pela barra guardam o lugar de onde saíram. */
  const remember = () => {
    if (origin === undefined) setOrigin(word);
  };
  const goBackToOrigin = () => {
    if (origin === undefined) return;
    const index = chapterAt(origin);
    setOrigin(undefined);
    openChapter(index, origin - starts[index]);
  };

  const wheelAt = useRef(0);
  const current = book.chapters[chapter];
  const notes = useReadingNotes({
    work,
    format: "epub",
    root: viewport,
    attribute: "data-chapter",
    revision: scrolling || chapter,
    section: chapter,
    where: (section) => book.chapters[section]?.title ?? "",
    onOpen: (place) => {
      remember();
      openChapter(place.section, place.word);
    },
    mapSources: () => ({ images: book.imageUrls }),
  });
  const closePanel = useCallback(() => setPanel(false), []);
  const chapterEnd = starts[chapter] + chapterWords[chapter].length;
  const chapterTitles = book.chapters.map(({ title: name }) => name);
  const progress: ProgressFacts = {
    position: screen.index + 1,
    total: screen.count,
    percent,
    time: remaining?.time,
    chapterTime:
      remaining && book.chapters.length > 1 ? chapterShare(remaining.seconds, chapterEnd - word, total - word) : undefined,
    unit: "tela",
  };
  const textCss = {
    fontSize,
    textAlign: style.align === "justify" ? ("justify" as const) : undefined,
    lineHeight: leadings[style.leading],
    fontFamily: style.family === "serif" ? "Georgia, 'Iowan Old Style', 'Times New Roman', serif" : "inherit",
  };

  return (
    <div
      ref={frame}
      style={{ right: notes.dock }}
      className={`absolute inset-0 overflow-hidden bg-canvas text-ink ${chrome.cursorHidden ? "cursor-none" : ""}`}
      onWheel={(event) => {
        if (scrolling || panel || rsvp || Math.abs(event.deltaY) < 8 || event.timeStamp - wheelAt.current < 280) return;
        wheelAt.current = event.timeStamp;
        turn(event.deltaY > 0 ? 1 : -1);
      }}
    >
      <div
        className="size-full"
        style={pageColors}
        onClick={(event) => {
          if (notes.tap(event.clientX, event.clientY)) return;
          if (zones.shown) zones.hide();
          if (scrolling) return chrome.toggle();
          const action = tapAction(event.clientX / view.width, event.clientY / view.height, tapLayout, tapInverted, reversed);
          if (action === "menu") chrome.toggle();
          else turn(action);
        }}
      >
        {scrolling ? (
          <div ref={viewport} onScroll={onScroll} onLoadCapture={relayout} className="size-full overflow-y-auto">
            <div className="mx-auto px-5 py-24" style={{ ...textCss, maxWidth: scrollWidths[style.margin] }}>
              {book.chapters.map(({ id, content }, index) => (
                <article key={id} data-chapter={index} className="epub-text mb-20">
                  {renderContent(content)}
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div
            ref={viewport}
            onLoadCapture={relayout}
            className="mx-auto h-full overflow-hidden py-16"
            style={{ width: textWidth }}
          >
            <article
              key={chapter}
              data-chapter={chapter}
              className="epub-text h-full"
              style={{
                ...textCss,
                columnWidth: columns === 2 ? (textWidth - GAP) / 2 : textWidth,
                columnGap: GAP,
                columnFill: "auto",
              }}
            >
              {renderContent(current.content)}
            </article>
          </div>
        )}
      </div>

      {dim > 0 && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5] bg-black" style={{ opacity: dim }} />}
      {zones.shown && !scrolling && <TapZonesPreview layout={tapLayout} inverted={tapInverted} rtl={reversed} />}
      {origin !== undefined && !rsvp && (
        <ReturnSpot label="Voltar onde estava" onReturn={goBackToOrigin} onDismiss={() => setOrigin(undefined)} />
      )}

      <ReaderBars
        chrome={chrome}
        docked={notes.dock > 0}
        title={title}
        subtitle={current.title}
        onBack={onBack}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        tools={
          <>
            <Select
              label="Capítulo"
              hideLabel
              className="mr-1 w-48"
              value={chapter}
              onChange={(event) => {
                remember();
                openChapter(Number(event.target.value));
              }}
            >
              {book.chapters.map(({ id, title: name }, index) => (
                <option key={id} value={index}>
                  {index + 1}. {name}
                </option>
              ))}
            </Select>
            <IconButton label="Mapa do livro" icon={MapIcon} onClick={() => setMap(true)} />
            {notes.buttons}
            <IconButton label="Diminuir o texto" hint="−" icon={AArrowDown} disabled={fontSize <= 14} onClick={() => changeFont(-1)} />
            <IconButton label="Aumentar o texto" hint="+" icon={AArrowUp} disabled={fontSize >= 32} onClick={() => changeFont(1)} />
            {scrolling && (
              <IconButton
                label={scrollingOn ? "Pausar a rolagem automática" : "Rolagem automática"}
                hint="A"
                icon={scrollingOn ? Pause : Play}
                pressed={scrollingOn}
                onClick={() => setAutoScroll(!scrollingOn)}
              />
            )}
            <IconButton label="Leitura rápida" hint="V" icon={Zap} onClick={() => setRsvp("paused")} />
            <IconButton label="Exibição" icon={SlidersHorizontal} pressed={panel} onClick={() => setPanel(!panel)} />
          </>
        }
        footer={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5 font-semibold tabular-nums">
              <IconButton label={reversed ? "Avançar" : "Voltar"} icon={ChevronLeft} onClick={() => turn(reversed ? 1 : -1)} />
              {percent}%
              <IconButton label={reversed ? "Voltar" : "Avançar"} icon={ChevronRight} onClick={() => turn(reversed ? -1 : 1)} />
            </span>
            <ChapterSlider
              word={word}
              total={total}
              starts={starts}
              titles={chapterTitles}
              reversed={reversed}
              valueText={`${percent}%, ${current.title}`}
              chapterAt={chapterAt}
              onChange={(target) => {
                remember();
                const index = chapterAt(target);
                openChapter(index, target - starts[index]);
              }}
            />
            <span className="flex items-center gap-3 text-xs text-mute">
              {status}
              <ProgressChip facts={progress} view={settings.progressView} basis={remaining?.basis} onView={(progressView) => update({ progressView })} />
              {editions}
            </span>
          </div>
        }
      />

      {panel && (
        <ReaderPanel label="Opções de exibição" chrome={chrome} onClose={closePanel}>
          <PanelGroup label="Modo de leitura">
            <Segmented
              label="Modo de leitura"
              className="w-full"
              value={mode}
              onChange={onMode}
              options={[
                { value: "page", label: "Páginas", icon: BookOpen },
                { value: "manga", label: "Mangá", icon: Undo2 },
                { value: "scroll", label: "Rolagem", icon: ScrollText },
              ]}
            />
          </PanelGroup>
          <PanelGroup label="Tema da página">
            <div role="group" aria-label="Tema da página" className="grid grid-cols-3 gap-1.5">
              {readingThemeList.map((value) => {
                const colors = value === "app" ? undefined : readingThemes[value];
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={style.theme === value}
                    onClick={() => changeStyle({ theme: value })}
                    style={colors && { background: colors.background, color: colors.heading }}
                    className={`min-h-10 rounded-lg border px-2 text-[13px] font-semibold ${
                      style.theme === value ? "border-accent ring-2 ring-accent/40" : "border-line"
                    } ${colors ? "" : "bg-canvas text-ink"}`}
                  >
                    {readingThemeLabels[value]}
                  </button>
                );
              })}
            </div>
          </PanelGroup>
          {style.theme === "app" && (
            <PanelGroup label="Tema do app">
              <Segmented
                label="Tema do app"
                className="w-full"
                value={theme}
                onChange={setTheme}
                options={[
                  { value: "dark", label: "Escuro" },
                  { value: "light", label: "Papel" },
                ]}
              />
            </PanelGroup>
          )}
          <PanelGroup label="Fonte">
            <Segmented
              label="Fonte"
              className="w-full"
              value={style.family}
              onChange={(family) => changeStyle({ family })}
              options={[
                { value: "serif", label: "Serifada" },
                { value: "sans", label: "Sem serifa" },
              ]}
            />
          </PanelGroup>
          <PanelGroup label="Entrelinha">
            <Segmented
              label="Entrelinha"
              className="w-full"
              value={style.leading}
              onChange={(leading) => changeStyle({ leading })}
              options={[
                { value: "compact", label: "Compacta" },
                { value: "normal", label: "Normal" },
                { value: "wide", label: "Ampla" },
              ]}
            />
          </PanelGroup>
          {scrolling ? (
            <ScrollSpeedOption settings={settings} update={update} />
          ) : (
            <TouchOptions settings={settings} update={update} onPreview={zones.show} />
          )}
          <DimOption settings={settings} update={update} />
          <ComfortOptions settings={settings} update={update} editions={inCollection} />
          <PanelGroup label="Margens">
            <Segmented
              label="Margens"
              className="w-full"
              value={style.margin}
              onChange={(margin) => changeStyle({ margin })}
              options={[
                { value: "small", label: "Estreitas" },
                { value: "normal", label: "Normais" },
                { value: "large", label: "Largas" },
              ]}
            />
          </PanelGroup>
          <PanelGroup label="Alinhamento">
            <Segmented
              label="Alinhamento"
              className="w-full"
              value={style.align}
              onChange={(align) => changeStyle({ align })}
              options={[
                { value: "start", label: "À esquerda" },
                { value: "justify", label: "Justificado" },
              ]}
            />
          </PanelGroup>
          {!scrolling && (
            <PanelGroup label="Colunas">
              <Segmented
                label="Colunas"
                className="w-full"
                value={style.columns}
                onChange={(value) => changeStyle({ columns: value })}
                options={[
                  { value: "auto", label: "Automáticas" },
                  { value: "one", label: "Uma" },
                ]}
              />
            </PanelGroup>
          )}
          <Button variant="quiet" className="w-full" onClick={restoreStyle}>
            Voltar ao padrão
          </Button>
        </ReaderPanel>
      )}

      {notes.layer}
      {map && (
        <BookMap
          titles={chapterTitles}
          starts={starts}
          lengths={chapterWords.map((words) => words.length)}
          word={word}
          secondsPerWord={remaining && total - word > 0 && remaining.seconds > 0 ? remaining.seconds / (total - word) : 0.3}
          onClose={() => setMap(false)}
          onPick={(index) => {
            setMap(false);
            if (index !== chapter) remember();
            openChapter(index);
          }}
        />
      )}
      {rsvp && (
        <RsvpOverlay
          key={chapter}
          autoPlay={rsvp === "playing"}
          words={chapterWords[chapter]}
          start={Math.max(0, word - starts[chapter])}
          chapterTitle={current.title}
          onWord={(local) => {
            anchor.current = local;
            setWord(starts[chapter] + local);
          }}
          onChapterEnd={() => {
            const next = chapterWords.findIndex((words, index) => index > chapter && words.length > 0);
            if (next < 0) return false;
            setRsvp("playing");
            openChapter(next);
            return true;
          }}
          onClose={() => {
            const place = articleOf(chapter) && anchor.current;
            setRsvp(false);
            if (typeof place === "number") {
              anchor.current = place;
              relayout();
            }
          }}
        />
      )}
    </div>
  );
}
