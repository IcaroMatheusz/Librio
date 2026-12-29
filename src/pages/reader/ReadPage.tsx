import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CloudOff, FileSearch, RotateCcw, StepBack, StepForward } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { positionInChapter } from "@shared/chapterNavigation";
import { validReadingContext, type ReadingContext } from "@shared/organization";

import { Cover } from "../../components/Cover";
import { Wizard } from "../../components/Wizard";
import { EpubReader, type EpubPosition } from "../../reader/EpubReader";
import { FixedReader } from "../../reader/FixedReader";
import { percentAt } from "../../reader/layout";
import { openPageSource, type PageSource } from "../../reader/pageSource";
import { useReaderSettings } from "../../reader/readerSettings";
import { isTyping } from "../../reader/shortcuts";
import { useReaderChrome } from "../../reader/useReaderChrome";
import { useReadingSession } from "../../reader/useReadingSession";
import { getBookFile } from "../../services/booksService";
import { extractEpub, type EpubDocument } from "../../services/epubReaderService";
import { getLocalBookFile, relocateLocalBook } from "../../services/localBooksService";
import { canRead, contextTitle, defaultContext, editionsIn, readPath } from "../../shelf/reading";
import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, IconButton, ProgressBar } from "../../ui/controls";
import { applyTheme, paintWindow, useAppTheme, windowColors } from "../../ui/theme";
import { errorText } from "../../ui/toastContext";

type Opened =
  | { kind: "pages"; source: PageSource }
  | { kind: "epub"; book: EpubDocument };

async function openEntry(entry: ShelfEntry, onProgress: (stage: string, percent: number | null) => void): Promise<Opened> {
  let file: Blob;
  if (entry.device?.available) {
    onProgress("Abrindo o arquivo", null);
    file = await getLocalBookFile(entry.device.id);
  } else if (entry.cloud) {
    onProgress("Baixando a obra", 0);
    file = await getBookFile(entry.cloud.file_path, entry.cloud.file_size, ({ percent }) =>
      onProgress("Baixando a obra", percent),
    );
  } else {
    throw new Error("O arquivo desta obra não está mais no local onde foi adicionado.");
  }
  if (entry.format === "epub") {
    const book = await extractEpub(
      file,
      (done, total) => onProgress("Organizando os capítulos", total ? Math.round((done / total) * 100) : null),
      entry.title,
    );
    return { kind: "epub", book };
  }
  onProgress("Preparando as páginas", 0);
  return {
    kind: "pages",
    source: await openPageSource(entry.format, file, (percent) => onProgress("Preparando as páginas", percent)),
  };
}

function close(opened: Opened) {
  if (opened.kind === "pages") opened.source.dispose();
  else opened.book.imageUrls.forEach((url) => URL.revokeObjectURL(url));
}

export default function ReadPage() {
  const { key = "" } = useParams();
  const [params] = useSearchParams();
  const shelf = useShelf();
  const navigate = useNavigate();
  const entry = shelf.lookup.get(key);
  // A obra aberta não muda de identidade enquanto o acervo se atualiza ao fundo.
  const [frozen, setFrozen] = useState<ShelfEntry>();
  if (entry && frozen?.key !== entry.key) setFrozen(entry);

  const requested = { kind: params.get("context"), id: params.get("id") };
  const edge = params.get("edge");
  const at = params.get("at") ?? undefined;
  if (frozen && frozen.key === (entry?.key ?? frozen.key) && (entry || frozen.key === key)) {
    return (
      <OpenBook
        key={`${frozen.key}:${edge ?? ""}:${at ?? ""}`}
        entry={frozen}
        requested={validReadingContext(requested) ? requested : undefined}
        edge={edge === "start" || edge === "end" ? edge : undefined}
        place={parsePlace(at)}
      />
    );
  }
  return (
    <main className="fixed inset-0 z-40 flex items-center justify-center bg-canvas p-6 text-center">
      {!shelf.ready || shelf.refreshing ? (
        <p role="status" className="text-sm text-mute">Abrindo a estante…</p>
      ) : (
        <div>
          <h1 className="text-lg font-bold">Esta obra não está no acervo</h1>
          <p className="mt-2 text-sm text-mute">Ela pode ter sido removida ou pertencer a outra conta.</p>
          <Button variant="primary" className="mt-5" onClick={() => navigate("/library")}>
            Voltar ao acervo
          </Button>
        </div>
      )}
    </main>
  );
}

interface Place {
  section: number;
  word: number;
}

/** "3.120": capítulo ou página, e a palavra dentro dele. */
function parsePlace(at: string | undefined): Place | undefined {
  const match = at?.match(/^(\d{1,6})\.(\d{1,9})$/);
  return match ? { section: Number(match[1]), word: Number(match[2]) } : undefined;
}

function OpenBook({ entry, requested, edge, place }: { entry: ShelfEntry; requested?: ReadingContext; edge?: "start" | "end"; place?: Place }) {
  const shelf = useShelf();
  const navigate = useNavigate();
  const [opened, setOpened] = useState<Opened>();
  const [stage, setStage] = useState<{ text: string; percent: number | null }>({ text: "Abrindo o arquivo", percent: null });
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [context] = useState(() => requested ?? defaultContext(shelf, entry));
  const source = useRef(entry);

  const reload = shelf.reload;
  useEffect(() => () => void reload(), [reload]);

  useEffect(() => {
    let active = true;
    let result: Opened | undefined;
    openEntry(source.current, (text, percent) => active && setStage({ text, percent })).then(
      (next) => {
        if (!active) return close(next);
        result = next;
        setOpened(next);
      },
      (failure: unknown) => active && setError(errorText(failure, "Não foi possível abrir esta obra.")),
    );
    return () => {
      active = false;
      if (result) close(result);
      setOpened(undefined);
    };
  }, [attempt]);

  const back = useCallback(() => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate("/library");
  }, [navigate]);

  function retry() {
    setError(undefined);
    setAttempt((value) => value + 1);
  }

  if (opened) return <Reading entry={entry} opened={opened} context={context} edge={edge} place={place} onBack={back} />;

  return (
    <main className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 bg-canvas p-6 text-center">
      {error ? <Wizard mood="angry" className="w-40" /> : <Cover entry={entry} className="w-36" />}
      {error ? (
        <div role="alert" className="max-w-md">
          <h1 className="text-lg font-bold text-balance">{entry.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-danger">{error}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={back}>Voltar</Button>
            {entry.device && (
              <Button
                icon={FileSearch}
                onClick={() =>
                  void relocateLocalBook(entry.device!.id)
                    .then((book) => {
                      if (!book) return;
                      source.current = { ...entry, device: book, offline: true };
                      void reload();
                      retry();
                    })
                    .catch((failure: unknown) => setError(errorText(failure)))
                }
              >
                Localizar arquivo
              </Button>
            )}
            <Button variant="primary" icon={RotateCcw} onClick={retry}>
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : (
        <div role="status" className="w-64">
          <h1 className="truncate text-base font-bold">{entry.title}</h1>
          <p className="mt-1 mb-4 text-sm text-mute tabular-nums">
            {stage.text}
            {stage.percent === null ? "…" : ` · ${stage.percent}%`}
          </p>
          <ProgressBar value={stage.percent ?? 8} label={stage.text} />
          <Button variant="quiet" className="mt-5" onClick={back}>
            Cancelar
          </Button>
        </div>
      )}
    </main>
  );
}

function Reading({
  entry,
  opened,
  context,
  edge,
  place,
  onBack,
}: {
  entry: ShelfEntry;
  opened: Opened;
  context: ReadingContext | undefined;
  edge?: "start" | "end";
  place?: Place;
  onBack: () => void;
}) {
  const shelf = useShelf();
  const navigate = useNavigate();
  const { theme } = useAppTheme();
  const { settings, update } = useReaderSettings(context && context.kind !== "category" ? context.id : entry.key);
  const chrome = useReaderChrome(settings.autoHide);
  const { report, remaining, syncFailed } = useReadingSession(entry, context, shelf.account, shelf.sync);
  const [leaving, setLeaving] = useState<-1 | 1>();
  const [epubBackground, setEpubBackground] = useState<string>();

  const editions = useMemo(() => (context ? editionsIn(shelf, context) : []), [context, shelf]);
  const index = editions.findIndex(({ key }) => key === entry.key);
  const previous = index > 0 ? editions[index - 1] : undefined;
  const next = index >= 0 ? editions[index + 1] : undefined;
  const collection = context && contextTitle(shelf, context);
  const subtitle = collection && editions.length > 1 ? `${collection} · ${index + 1} de ${editions.length}` : entry.detail;

  const openEdition = useCallback(
    (target: ShelfEntry | undefined, at?: "start" | "end") => {
      if (target && canRead(target)) navigate(readPath(target, context, at), { replace: true });
    },
    [context, navigate],
  );
  // Uma edição já concluída recomeça; uma em andamento continua de onde parou.
  const openNext = useCallback(
    () => openEdition(next, next && next.checkpoint.percent >= 100 ? "start" : undefined),
    [next, openEdition],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Painel de opções e leitura rápida tratam as próprias teclas.
      if (document.querySelector("[data-reader-layer]")) return;
      if (event.defaultPrevented || isTyping(event) || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "Escape") {
        if (leaving) setLeaving(undefined);
        else onBack();
      } else if (event.key.toLowerCase() === "n") openNext();
      else if (event.key.toLowerCase() === "b") openEdition(previous);
      else if (leaving === 1 && (event.key === "Enter" || event.key === "ArrowRight" || event.key === " ")) {
        event.stopImmediatePropagation();
        event.preventDefault();
        openNext();
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [leaving, onBack, openEdition, openNext, previous]);

  // Os botões da janela acompanham o fundo do leitor e deixam de chamar atenção.
  const { backdrop } = settings;
  const isEpub = opened.kind === "epub";
  useEffect(() => {
    if (chrome.visible) paintWindow(windowColors[theme]);
    else if (isEpub && epubBackground) paintWindow({ color: epubBackground, symbolColor: "#8C84A3" });
    else if (isEpub) {
      paintWindow(theme === "dark" ? { color: "#171A27", symbolColor: "#90A1B9" } : { color: "#FFFAF0", symbolColor: "#79716B" });
    } else {
      paintWindow(
        {
          ink: { color: "#0F111A", symbolColor: "#62748E" },
          black: { color: "#000000", symbolColor: "#62748E" },
          paper: { color: "#E9E1D2", symbolColor: "#79716B" },
        }[backdrop],
      );
    }
  }, [backdrop, chrome.visible, epubBackground, isEpub, theme]);
  useEffect(() => () => applyTheme(), []);

  const { betweenEditions } = settings;
  const leave = useCallback((direction: -1 | 1) => {
    if (direction === -1 && !previous) return;
    // Sem a tela entre edições, a leitura segue direto quando há para onde ir.
    if (!betweenEditions && direction > 0 && next && canRead(next)) openNext();
    else setLeaving(direction);
  }, [betweenEditions, next, openNext, previous]);

  const count = opened.kind === "pages" ? opened.source.count : 0;
  const savedPage = opened.kind === "pages" ? positionInChapter(count, entry.checkpoint.page, entry.checkpoint.percent, edge) - 1 : 0;
  const askedPage = place && Math.min(count - 1, place.section);
  const onPages = useCallback(
    (page: number, lastVisible: number) => {
      const percent = percentAt(lastVisible, count);
      report({
        percent,
        fraction: (lastVisible + 1) / count,
        page: page + 1,
        pageCount: count,
        final: lastVisible === count - 1,
      });
    },
    [count, report],
  );
  const onEpub = useCallback(
    ({ word, percent, final }: EpubPosition) =>
      report({ percent, fraction: final ? 1 : percent / 100, epubWord: word, final }),
    [report],
  );

  // Deixa a próxima edição da nuvem pronta antes de esta terminar.
  const nearEnd = Boolean(remaining && remaining.time === "Leitura concluída");
  const nextCloud = next && !next.offline ? next.cloud : undefined;
  useEffect(() => {
    if (nearEnd && nextCloud) void getBookFile(nextCloud.file_path, nextCloud.file_size, () => {}).catch(() => {});
  }, [nearEnd, nextCloud]);

  const status = (
    <>
      {syncFailed && (
        <span className="flex items-center gap-1.5" title="A posição está salva neste computador e será enviada depois.">
          <CloudOff aria-hidden="true" size={14} />
          Salvo aqui
        </span>
      )}
    </>
  );
  const switcher = editions.length > 1 && (
    <span className="flex">
      <IconButton
        label={previous ? `Edição anterior: ${previous.title}` : "Primeira edição"}
        hint="B"
        icon={StepBack}
        disabled={!previous || !canRead(previous)}
        onClick={() => openEdition(previous)}
      />
      <IconButton
        label={next ? `Próxima edição: ${next.title}` : "Última edição"}
        hint="N"
        icon={StepForward}
        disabled={!next || !canRead(next)}
        onClick={openNext}
      />
    </span>
  );

  const ending = (direction: -1 | 1) => {
    const target = direction > 0 ? next : previous;
    return (
      <div className="flex max-w-sm flex-col items-center text-center">
        {target ? <Cover entry={target} className="mb-5 w-32" /> : <Wizard mood="happy" className="mb-4 w-40" />}
        <h2 className="text-xl font-bold text-balance">
          {target ? target.title : collection && editions.length > 1 ? `Você terminou ${collection}` : "Fim da leitura"}
        </h2>
        <p className="mt-1.5 text-sm text-mute">
          {target
            ? direction > 0
              ? `Próxima edição${collection ? ` em ${collection}` : ""}`
              : "Edição anterior"
            : "Sua leitura foi marcada como concluída."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={onBack}>Voltar ao acervo</Button>
          {target && canRead(target) && (
            <Button variant="primary" icon={ArrowRight} onClick={() => (direction > 0 ? openNext() : openEdition(target, "end"))}>
              {direction > 0 ? "Continuar" : "Abrir"}
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="fixed inset-0 z-40 bg-canvas text-ink">
      {opened.kind === "pages" ? (
        <FixedReader
          source={opened.source}
          work={entry.key}
          format={entry.format}
          initialPage={askedPage ?? savedPage}
          savedPage={askedPage !== undefined && savedPage > 0 && savedPage !== askedPage ? savedPage : undefined}
          title={entry.title}
          subtitle={subtitle}
          settings={settings}
          update={update}
          chrome={chrome}
          onBack={onBack}
          onPosition={onPages}
          onLeave={leave}
          status={status}
          remaining={remaining}
          editions={switcher}
          inCollection={editions.length > 1}
          endOfScroll={
            <div className="rounded-2xl bg-surface px-8 py-10">{ending(1)}</div>
          }
        />
      ) : (
        <EpubReader
          book={opened.book}
          work={entry.key}
          initialPlace={place}
          initialWord={edge === "start" ? 0 : edge === "end" ? Number.MAX_SAFE_INTEGER : entry.checkpoint.epubWord}
          initialPercent={entry.checkpoint.percent}
          title={entry.title}
          settings={settings}
          update={update}
          chrome={chrome}
          onBack={onBack}
          onPosition={onEpub}
          onLeave={leave}
          status={status}
          remaining={remaining}
          editions={switcher}
          inCollection={editions.length > 1}
          onBackground={setEpubBackground}
        />
      )}
      {leaving && (
        <div
          role="dialog"
          aria-label={leaving > 0 ? "Fim da edição" : "Início da edição"}
          onClick={(event) => event.target === event.currentTarget && setLeaving(undefined)}
          className="enter absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-6"
        >
          <div className="relative rounded-2xl bg-surface px-10 py-9">
            {ending(leaving)}
            <button
              type="button"
              autoFocus={leaving < 0}
              onClick={() => setLeaving(undefined)}
              className="mx-auto mt-3 block rounded-md px-3 py-1.5 text-sm font-medium text-mute hover:bg-hover hover:text-ink"
            >
              Ficar nesta página
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
