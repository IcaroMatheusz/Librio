import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { LibraryButton, libraryType, themedStyles, useLibraryTheme, type LibraryIcon } from '../../src/design/libraryTheme';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, Pressable, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Action } from '../../src/components/atoms';
import { BalloonLayer } from '../../src/components/BalloonLayer';
import ComicReader from '../../src/components/ComicReader';
import PdfReader, { type ReadingMode } from '../../src/components/PdfReader';
import RarExtractor from '../../src/components/RarExtractor';
import { cachedCloudFile, cachedVolumeOrder, cloudVolumeOrder, downloadCloudBook, flushCloudPosition, readSyncPreference } from '../../src/lib/cloudShelf';
import { hasCloudLink, hasReadingPosition, latestCheckpoint } from '../../src/lib/libraryEntries';
import { resolveLibraryReading, type ReaderTarget } from '../../src/lib/libraryAccess';
import { getLocalFile, localChapters, localProgressKey, localTitle, reconnectLocalBook } from '../../src/lib/local';
import { extractNativeComic, indexComicZip, readEpubHtml, type IndexedComic, type ReaderPage } from '../../src/lib/reader';
import { getReadingFormat, type Book, type LocalBook, type ReadingFormat } from '../../src/lib/types';
import { estimateRemaining, sampleReadingPace, type ReadingPace } from '../../src/lib/readingPace';
import { saveAutomaticCover } from '../../src/lib/localCovers';
import { adjacentChapters, pageStep, positionInChapter, type ChapterDirection, type ChapterEdge } from '../../src/lib/chapterNavigation';
import { boundPercent, cloudProgressKey, readCheckpoint, recordReading, recordVolumeAccess, type Checkpoint } from '../../src/lib/readingHistory';
import { IconButton } from '../../src/components/IconButton';
import { useReaderSettings } from '../../src/components/ReaderSettings';
import { OpeningIndicator } from '../../src/components/Loading';
import { Wizard } from '../../src/components/Wizard';
import { PageGrid, type LoadPage } from '../../src/components/PageThumb';
import { SegmentControl } from '../../src/components/SegmentControl';
import { backdrops, balloonLooks, balloonScales, textFamilies, textLeadings, type ReaderLook } from '../../src/lib/readerLook';
import { tapAction, tapLayoutLabels, tapLayouts } from '../../src/lib/tapZones';
import { nextView, progressLabel, shownView, type ProgressFacts } from '../../src/lib/progressViews';
import { ChapterEnd, ReturnSpot, TapZonesOverlay } from '../../src/components/ReaderExtras';
import { useZonePreview } from '../../src/lib/useZonePreview';
import { readingThemeLabels, readingThemeList, readingThemes, readingWidths } from '../../src/lib/readingThemes';
import { canFindBalloons } from '../../src/lib/balloons';
import { usePdfPages } from '../../src/lib/pdfPages';
import { PagePicker } from '../../src/components/PagePicker';
import { ReadingProgress } from '../../src/components/ReadingProgress';
import { pageTurnLabels, pageTurns, type PageCommand } from '../../src/lib/pageNavigation';
import type { RsvpSettings } from '../../src/lib/rsvpSettings';
import { nativeMedia } from '../../src/lib/nativeMedia';
import { AppSheet, useFeedback } from '../../src/components/AppSheet';
import { contextChapters } from '../../src/lib/readerContext';
import { validReadingContext, workId } from '../../src/lib/organization';
import { useReadingNotes } from '../../src/components/notebook/useReadingNotes';
import { useReadingActivity } from '../../src/lib/useReadingActivity';
import { ShelfAccess } from '../../src/components/ShelfAccess';

type Source = { file: File; format: ReadingFormat; title: string; key: string; onDevice: boolean; book?: Book; localBook?: LocalBook; sync?: boolean; resumeEstimate?: string; account?: string; work?: string };
type Target = ReaderTarget;
type Chapters = { previous?: Target; next?: Target; count: number; index: number };
type ReadingControls = {
  mode: ReadingMode;
  setMode: (mode: ReadingMode) => void;
  fontScale: number;
  setFontScale: (value: number) => void;
  controls: boolean;
  setControls: (value: boolean | ((current: boolean) => boolean)) => void;
};
const modes: { value: ReadingMode; label: string; icon: LibraryIcon }[] = [
  { value: 'page', label: 'Páginas', icon: 'book-open' },
  { value: 'manga', label: 'Mangá', icon: 'undo-2' },
  { value: 'vertical', label: 'Rolagem', icon: 'scroll-text' },
];
const dimSteps = [{ value: '0', label: 'Nada' }, { value: '0.2', label: '20%' }, { value: '0.4', label: '40%' }, { value: '0.6', label: '60%' }];
const speedSteps = [{ value: '30', label: 'Lenta' }, { value: '60', label: 'Média' }, { value: '120', label: 'Rápida' }];
const nearest = (value: number, steps: { value: string }[]) =>
  steps.reduce((best, step) => Math.abs(Number(step.value) - value) < Math.abs(Number(best) - value) ? step.value : best, steps[0].value);
const balloonSizes: { value: ReaderLook['balloonSize']; label: string }[] = [
  { value: 'small', label: 'Pequeno' }, { value: 'medium', label: 'Médio' }, { value: 'large', label: 'Grande' }, { value: 'huge', label: 'Enorme' },
];
function Choice<T extends string>({ label, ...props }: { label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  const { colors } = useLibraryTheme();
  return <View style={{ gap: 6 }}>
    <Text style={[libraryType.label, { color: colors.secondary }]}>{label}</Text>
    <SegmentControl label={label} stretch {...props} />
  </View>;
}

/** A titled part of the settings sheet, so a long list reads as a few groups. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useLibraryTheme();
  return <View accessibilityRole="summary" accessibilityLabel={title} style={[sheetStyles.section, { borderTopColor: colors.border }]}>
    <Text accessibilityRole="header" style={[sheetStyles.sectionTitle, { color: colors.muted }]}>{title.toUpperCase()}</Text>
    {children}
  </View>;
}

/** On or off, as a switch beside the words, in place of a Sim and Não pair. */
function Toggle({ label, detail, value, onChange }: { label: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  const { colors } = useLibraryTheme();
  return <View style={sheetStyles.toggle}>
    <View style={sheetStyles.toggleText}>
      <Text style={[sheetStyles.toggleLabel, { color: colors.text }]}>{label}</Text>
      {!!detail && <Text style={[sheetStyles.toggleDetail, { color: colors.muted }]}>{detail}</Text>}
    </View>
    <Switch accessibilityLabel={label} value={value} onValueChange={onChange}
      trackColor={{ false: colors.controlBorder, true: colors.accent }} thumbColor={value ? colors.onAccent : colors.secondary} />
  </View>;
}

const sheetStyles = StyleSheet.create({
  section: { gap: 14, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  sectionTitle: { fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: 0.9 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  toggleText: { flex: 1, gap: 2 },
  toggleLabel: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  toggleDetail: { fontSize: 13, lineHeight: 18 },
});

const footerViews = [{ value: 'time', label: 'Tempo' }, { value: 'left', label: 'O que falta' }, { value: 'percent', label: '%' }] as const;

let externalCachePrepared = false;
function externalSessionFile() {
  const folder = new Directory(Paths.cache, 'librio-external');
  folder.create({ intermediates: true, idempotent: true });
  if (!externalCachePrepared) {
    // A killed process cannot run the previous reader's unmount cleanup.
    for (const entry of folder.list()) {
      if (entry instanceof File && /^\d+-[a-z0-9]+\.pdf$/.test(entry.name)) entry.delete();
    }
    externalCachePrepared = true;
  }
  return new File(folder, `${Date.now()}-${Math.random().toString(36).slice(2)}.pdf`);
}

async function loadCheckpoint(source: Source, remote?: Checkpoint) {
  const [device, local] = await Promise.all([readCheckpoint(source.key),
    source.book && source.localBook ? readCheckpoint(localProgressKey(source.localBook)) : undefined]);
  if (source.resumeEstimate && !hasReadingPosition(device)) {
    const otherCopy = await readCheckpoint(source.resumeEstimate);
    return { percent: latestCheckpoint(otherCopy, remote).percent };
  }
  return latestCheckpoint(device, local, source.sync ? remote : undefined);
}

function saveCheckpoint(source: Source, checkpoint: Checkpoint, syncCloud: boolean) {
  if (!source.key) return;
  if (source.book && source.localBook) void recordReading(localProgressKey(source.localBook), { ...checkpoint, pendingCloud: false }).catch(() => {});
  const saved = { ...checkpoint, pendingCloud: !!source.sync && (syncCloud || checkpoint.pendingCloud) };
  void recordReading(source.key, saved).then(() => {
    if (source.book && saved.pendingCloud) return flushCloudPosition(source.book, saved);
  }).catch(() => {});
}

export default function Reader() {
  const { id, localKey, uri, volume, offline, remote, context, contextId, mark } = useLocalSearchParams<Target>();
  return <ShelfAccess guest={offline === '1' || id === 'external'}>
    <ReaderSequence key={JSON.stringify([id, localKey, uri, volume, offline, remote, context, contextId, mark])}
      initial={{ id, localKey, uri, volume, offline, remote, context, contextId, mark }} />
  </ShelfAccess>;
}

/** A miniatura espera o documento abrir. */
const noPage: LoadPage = () => Promise.reject(new Error('PDF ainda fechado.'));

function ReaderSequence({ initial }: { initial: Target }) {
  const [selection, setSelection] = useState<{ target: Target; edge?: ChapterEdge; revision: number }>({ target: initial, revision: 0 });
  const [mode, setMode] = useState<ReadingMode>('page');
  const [fontScale, setFontScale] = useState(1);
  const [controls, setControls] = useState(true);

  return <ReadingSession key={selection.revision} {...selection.target} edge={selection.edge}
    controls={controls} setControls={setControls} mode={mode} setMode={setMode} fontScale={fontScale} setFontScale={setFontScale}
    retry={() => setSelection((current) => ({ ...current, revision: current.revision + 1 }))}
    openChapter={(target, edge) => setSelection((current) => ({ target, edge, revision: current.revision + 1 }))} />;
}

function ReadingSession({ id, localKey, uri, volume, offline, remote, context, contextId, mark, edge, retry, openChapter, mode, setMode, fontScale, setFontScale, controls, setControls }:
  Target & ReadingControls & { edge?: ChapterEdge; retry: () => void; openChapter: (target: Target, edge: ChapterEdge) => void }) {
  const s = useStyles();
  const notify = useFeedback();
  const activeContext = useMemo(() => {
    const candidate = { kind: context, id: contextId };
    return validReadingContext(candidate) ? candidate : undefined;
  }, [context, contextId]);
  const window = useWindowDimensions();
  const short = window.height < 460;
  const roomy = window.width >= 600;
  const [browsing, setBrowsing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const runEpub = useCallback((script: string) => epub.current?.injectJavaScript(script), []);
  const [correcting, setCorrecting] = useState(false);
  const [bars, setBars] = useState({ top: 0, bottom: 0 });
  const { mode: appearance, colors, setPreference } = useLibraryTheme();
  const [source, setSource] = useState<Source | null>(null);
  const [recover, setRecover] = useState<LocalBook | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [status, setStatus] = useState('Abrindo a obra…');
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [command, setCommand] = useState<PageCommand | null>(null);
  const [pages, setPages] = useState<ReaderPage[]>([]);
  const [comicIndex, setComicIndex] = useState<IndexedComic>();
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [html, setHtml] = useState('');
  const [epubReady, setEpubReady] = useState(false);
  const [rsvpActive, setRsvpActive] = useState(false);
  const { fade: fadePreference, slide: slidePreference, flip: flipPreference, turn, setTurn, reducedMotion, open: openPreferences, rsvp, setRsvp, look, setLook } = useReaderSettings();
  const fade = fadePreference && !reducedMotion;
  const slide = slidePreference && !reducedMotion;
  const flip = flipPreference && !reducedMotion;
  const initialFont = useRef(fontScale).current;
  const [percent, setPercent] = useState(0);
  const [epubStats, setEpubStats] = useState({ words: 0, screens: 1, screen: 1 });
  const [epubLocation, setEpubLocation] = useState<number>();
  /** Where each chapter starts, as fractions of the book, for the marks on the bar. */
  const [epubMarks, setEpubMarks] = useState<number[]>([]);
  const [chapters, setChapters] = useState<Chapters>({ index: -1, count: 0 });
  /** Page or screen a jump came from, to go back to it. */
  const [origin, setOrigin] = useState<{ at: number; left: boolean } | null>(null);
  /** The card between two chapters is up. */
  const [ending, setEnding] = useState(false);
  const [autoScrolling, setAutoScrolling] = useState(false);
  const [touches, setTouches] = useState(0);
  const moving = useRef(false);
  const checkingChapter = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const displayedPage = useRef<number | null>(null);
  const requestedPage = useRef<number | null>(null);
  const checkpoint = useRef<Checkpoint>({ percent: 0 });
  const [pace, setPace] = useState<ReadingPace>({ seconds: 0, fraction: 0 });
  const lastReading = useRef<{ position: number; time: number } | null>(null);
  const epub = useRef<WebView<object>>(null);
  const epubTheme = `document.documentElement.dataset.theme = ${JSON.stringify(appearance)};true;`;
  useEffect(() => {
    if (epubReady) epub.current?.injectJavaScript(epubTheme);
  }, [epubReady, epubTheme]);
  const epubSource = useMemo(() => ({ html }), [html]);
  const rsvpRunning = useRef(false);

  const showComic = useCallback((found: ReaderPage[], localBook?: LocalBook) => {
    const saved = checkpoint.current;
    setPage(positionInChapter(found.length, saved.page, saved.percent, edge));
    setPages(found);
    if (localBook && found[0]) void saveAutomaticCover(localBook, new File(found[0].uri)).catch(() => {});
  }, [edge]);

  useEffect(() => {
    let active = true;
    const extraction = new AbortController();
    let extracted: Directory | null = null;
    let processing = false;
    let indexed: IndexedComic | undefined;
    let temporaryPdf: File | undefined;
    let copyingPdf = false;

    void (async () => {
      try {
        let opened: Source;
        let remoteCheckpoint: Checkpoint | undefined;
        if (id === 'external') {
          if (!uri || !nativeMedia?.openExternalPdf) throw new Error('PDF indisponível');
          temporaryPdf = externalSessionFile();
          copyingPdf = true;
          try {
            const title = await nativeMedia.openExternalPdf(uri, temporaryPdf.uri);
            if (!active) return;
            opened = { file: temporaryPdf, title, format: 'pdf', key: '', onDevice: true };
          } finally {
            copyingPdf = false;
            if (!active && temporaryPdf.exists) temporaryPdf.delete();
          }
        } else {
          const selection = await resolveLibraryReading({ id, localKey, uri, offline, remote });
          const { localBook, book } = selection;
          const localFile = localBook && getLocalFile(localBook);
          const linked = hasCloudLink(localBook, book);
          const cloudSource = book && (!localFile || linked) ? book : undefined;
          const sync = book && await readSyncPreference(book.user_id);
          remoteCheckpoint = sync ? selection.cloudCheckpoint : undefined;
          const format = localFile && localBook ? localBook.format : getReadingFormat(book?.file_type);
          if (!format) {
            if (active) {
              if (localBook) setRecover(localBook);
              setError(localBook ? 'Selecione o arquivo original para recuperar a leitura e salvá-lo no Librio.'
                : 'Esta obra está indisponível. Confira o acervo e tente novamente.');
            }
            return;
          }
          if (localBook && !volume && !context) {
            const neighbors = localChapters(selection.local, localBook);
            if (active) setChapters({
              index: neighbors.index, count: neighbors.count,
              previous: neighbors.previous && { id: 'local', localKey: workId(neighbors.previous), offline },
              next: neighbors.next && { id: 'local', localKey: workId(neighbors.next), offline },
            });
          }
          let file = localFile || (book && cachedCloudFile(book));
          if (!file && book) {
            if (active) setStatus('Preparando a obra…');
            file = await downloadCloudBook(book);
          }
          if (!file) throw new Error('Arquivo indisponível');
          opened = { file, format, onDevice: !!localFile, title: localBook?.title ?? book?.title ?? localTitle(localBook?.name ?? ''),
            key: cloudSource ? cloudProgressKey(cloudSource.id) : localBook ? localProgressKey(localBook) : '',
            book: cloudSource, localBook: localFile || linked ? localBook : undefined, sync: !!cloudSource && sync,
            resumeEstimate: book && !cloudSource ? cloudProgressKey(book.id) : undefined, account: selection.userId,
            work: workId(localBook ?? selection.local.find((copy) => hasCloudLink(copy, book)), book) };
          if (activeContext) {
            const neighbors = await contextChapters(activeContext, selection.local, localBook, book, selection.userId).catch(() => undefined);
            if (active && neighbors) setChapters(neighbors);
          }
          if (volume && book && !activeContext) {
            const showOrder = (order: string[]) => {
              const neighbors = adjacentChapters(order, book.id);
              if (active && neighbors.index >= 0) setChapters({
                index: neighbors.index, count: neighbors.count,
                previous: neighbors.previous ? { id: neighbors.previous, volume } : undefined,
                next: neighbors.next ? { id: neighbors.next, volume } : undefined,
              });
            };
            showOrder(await cachedVolumeOrder(book.user_id, volume));
            void cloudVolumeOrder(book.user_id, volume).then(showOrder).catch(() => {});
          }
        }

        const saved: Checkpoint = opened.key ? await loadCheckpoint(opened, remoteCheckpoint) : { percent: 0 };
        if (!active) return;
        checkpoint.current = saved;
        setPercent(edge === 'start' ? 0 : edge === 'end' ? 100 : saved.percent);
        if (saved.pace) setPace(saved.pace);
        setPage(saved.page ?? 1);
        setSource(opened);
        if (opened.format === 'pdf') {
          setStatus('Renderizando o PDF…');
          return;
        }
        if (opened.format === 'epub') {
          setStatus('Preparando o texto…');
          const start = edge === 'start' ? 0 : edge === 'end' ? 100 : saved.percent;
          const content = await readEpubHtml(opened.file.uri, initialFont, start, extraction.signal, edge ? undefined : saved.epubWord);
          if (active) setHtml(content);
          return;
        }
        setStatus('Organizando as páginas…');
        extracted = new Directory(Paths.cache, 'librio-pages-v2', `${Date.now()}-${Math.random().toString(36).slice(2)}`);
        extracted.create({ intermediates: true });
        processing = true;
        try {
          if (opened.format === 'cbr') {
            let found: ReaderPage[] | null = null;
            try {
              found = await extractNativeComic(opened.file, extracted, extraction.signal);
            } catch (error) {
              if (!active) return;
              // Some solid RAR4 archives require the alternate decoder.
              if (!(error instanceof Error) || !/solid/i.test(error.message)) throw error;
            }
            if (active && found) showComic(found, opened.localBook);
            else if (active) {
              const fallback = new Directory(extracted, 'rar-fallback');
              fallback.create();
              setDirectory(fallback);
            }
          } else {
            indexed = await indexComicZip(opened.file.uri, extracted);
            if (!active) {
              await indexed.close();
              return;
            }
            const saved = checkpoint.current;
            setPage(positionInChapter(indexed.count, saved.page, saved.percent, edge));
            setComicIndex(indexed);
          }
        } finally {
          processing = false;
          if (!active && extracted.exists) extracted.delete();
        }
      } catch (cause) {
        if (!active) return;
        console.warn('Librio reader:', cause instanceof Error ? cause.name : 'open failed');
        if (temporaryPdf?.exists) temporaryPdf.delete();
        if (id === 'external') {
          setError('Reabra o PDF pelo aplicativo de origem e confira se ele está disponível para leitura.');
          return;
        }
        setError(id === 'local'
          ? 'Confira se o arquivo está completo, sem senha e em um formato compatível.'
          : 'Confira sua conexão e tente abrir a obra novamente.');
      }
    })();

    return () => {
      active = false;
      extraction.abort();
      if (!copyingPdf && temporaryPdf?.exists) temporaryPdf.delete();
      if (indexed) {
        void indexed.close().finally(() => { if (extracted?.exists) extracted.delete(); }).catch(() => {});
      } else if (!processing && extracted?.exists) extracted.delete();
    };
  }, [activeContext, context, id, localKey, uri, volume, offline, remote, edge, initialFont, showComic]);

  const needsComicLayout = mode === 'vertical' && !!comicIndex && pages.length === 0;
  useEffect(() => {
    if (!comicIndex || !needsComicLayout) return;
    const controller = new AbortController();
    void (async () => {
      const ordered: ReaderPage[] = [];
      for (let number = 1; number <= comicIndex.count && !controller.signal.aborted; number += 1) {
        ordered.push(await comicIndex.getPage(number, controller.signal));
      }
      if (!controller.signal.aborted) setPages(ordered);
    })().catch(() => { if (!controller.signal.aborted) setError('Não foi possível montar a rolagem deste quadrinho.'); });
    return () => controller.abort();
  }, [comicIndex, needsComicLayout]);

  const persist = useCallback((value: number, current?: number, count = 0, word?: number) => {
    if (!source || moving.current || !Number.isFinite(value)) return;
    const normalized = boundPercent(value < 100 ? Math.min(99, value) : 100);
    const position = Math.max(0, Math.min(1, value / 100));
    const time = Date.now();
    const previous = lastReading.current;
    let measured = checkpoint.current.pace;
    if (rsvpRunning.current) lastReading.current = null;
    else if (!previous || previous.position !== position) {
      lastReading.current = { position, time };
      if (previous) {
        const baseline = measured ?? { seconds: 0, fraction: 0 };
        const sample = sampleReadingPace(baseline, previous.position, position, (time - previous.time) / 1000, count);
        if (sample !== baseline) { measured = sample; setPace(sample); }
      }
    }
    if (normalized === checkpoint.current.percent && current === checkpoint.current.page && word === checkpoint.current.epubWord
      && measured === checkpoint.current.pace && (!count || count === checkpoint.current.pageCount)
      && activeContext?.kind === checkpoint.current.context?.kind && activeContext?.id === checkpoint.current.context?.id
      && volume === checkpoint.current.volumeId && checkpoint.current.lastReadAt) return;
    const syncCloud = normalized !== checkpoint.current.percent;
    checkpoint.current = { percent: normalized, page: current, epubWord: word, pace: measured, lastReadAt: Date.now(),
      volumeId: volume, context: activeContext, pageCount: count || checkpoint.current.pageCount };
    setPercent(position * 100);
    saveCheckpoint(source, checkpoint.current, syncCloud);
  }, [activeContext, source, volume]);

  const onPage = useCallback((current: number, count: number) => {
    if (moving.current || current < 1 || count < current) return;
    const changed = displayedPage.current !== null && displayedPage.current !== current;
    requestedPage.current = null;
    displayedPage.current = current;
    setPage(current);
    setTotal(count);
    if (changed) persist(current / count * 100, current, count);
    else if (!checkpoint.current.pageCount || activeContext?.kind !== checkpoint.current.context?.kind
      || activeContext?.id !== checkpoint.current.context?.id || volume !== checkpoint.current.volumeId) {
      persist(checkpoint.current.percent, current, count);
    }
  }, [activeContext, persist, volume]);

  function crossChapter(direction: ChapterDirection) {
    const target = direction === -1 ? chapters.previous : chapters.next;
    if (!target || moving.current || checkingChapter.current) return;
    checkingChapter.current = true;
    void (async () => {
      try {
        if (target.id === 'unavailable') throw new Error('Arquivo indisponível');
        const selected = await resolveLibraryReading(target);
        if (selected.userId !== source?.account) return;
        if (!selected.localBook || !getLocalFile(selected.localBook)) {
          if (!selected.book) throw new Error('Arquivo indisponível');
          if (!cachedCloudFile(selected.book)) await downloadCloudBook(selected.book);
        }
        if (!mounted.current) return;
        if (direction === 1) persist(100, textMode ? undefined : total, total);
        moving.current = true;
        openChapter(target, direction === 1 ? 'start' : 'end');
      } catch {
        if (mounted.current) notify('Obra indisponível', 'Confira a cópia no aparelho ou a conexão para abrir a obra na nuvem.');
      } finally { checkingChapter.current = false; }
    })();
  }

  function go(direction: ChapterDirection) {
    if (!total || moving.current) return;
    const next = pageStep(requestedPage.current ?? displayedPage.current ?? page, total, direction);
    if (next === undefined) {
      if (requestedPage.current !== null) return;
      // The card names the next chapter first, unless the reader turned it off.
      if (direction === 1 && chapters.next && look.betweenChapters) setEnding(true);
      else crossChapter(direction);
      return;
    }
    showPage(next, 'step');
  }

  function showPage(next: number, kind: PageCommand['kind']) {
    if (next < 1 || next > total || next === requestedPage.current) return;
    if (next === displayedPage.current) requestedPage.current = null;
    else requestedPage.current = next;
    setCommand({ page: next, kind });
  }

  function jumpToPage(next: number) {
    lastReading.current = null;
    const current = textMode ? epubStats.screen : page;
    if (origin === null && Math.abs(next - current) > 2) setOrigin({ at: current, left: false });
    if (textMode) epub.current?.injectJavaScript(`window.LibrioJumpToScreen?.(${next});true;`);
    else showPage(next, 'jump');
  }

  function changeMode(value: ReadingMode) {
    if (value === mode) return;
    const current = displayedPage.current;
    requestedPage.current = null;
    // The horizontal modes share their resident pages and the current command.
    setCommand(current ? { page: current, kind: 'jump' } : null);
    setMode(value);
  }

  function tapPage(x: number, width: number, y?: number, height?: number) {
    zones.hide();
    const action = width <= 0 || mode === 'vertical' ? 'menu'
      : tapAction(x / width, y !== undefined && height ? y / height : 0.5, look.tapLayout, look.tapInverted, mode === 'manga');
    if (action === 'menu') setControls((visible) => !visible);
    else go(action);
  }

  function onEpubMessage(event: WebViewMessageEvent) {
    if (moving.current) return;
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (notes.onMessage(message)) return;
      if (message.type === 'tap') setControls((value) => !value);
      if (message.type === 'boundary' && (message.direction === -1 || message.direction === 1)) {
        if (message.direction === 1 && chapters.next && look.betweenChapters) setEnding(true);
        else crossChapter(message.direction);
      }
      if (message.type === 'rsvp-settings') setRsvp(message as Partial<RsvpSettings>);
      if (message.type === 'rsvp-mode') {
        rsvpRunning.current = message.active === true;
        setRsvpActive(rsvpRunning.current);
        lastReading.current = null;
      }
      if ((message.type === 'ready' || message.type === 'progress') && Number.isFinite(message.progress)
        && Number.isSafeInteger(message.screens) && message.screens > 0
        && Number.isSafeInteger(message.screen) && message.screen > 0 && message.screen <= message.screens
        && Number.isSafeInteger(message.words) && message.words >= 0) {
        if (Array.isArray(message.marks)) {
          const marks = (message.marks as unknown[]).filter((mark): mark is number => typeof mark === 'number' && mark > 0 && mark < 1).slice(0, 400);
          setEpubMarks((current) => current.length === marks.length && current.every((mark, index) => Math.abs(mark - marks[index]) < 0.001) ? current : marks);
        }
        setEpubStats((current) => current.screens === message.screens && current.screen === message.screen && current.words === message.words
          ? current : { words: message.words, screens: message.screens, screen: message.screen });
        const progress = Math.min(100, Math.max(0, message.progress));
        setPercent(progress);
        const word = Number.isSafeInteger(message.word) && message.word >= 0 && message.word < message.words ? message.word : undefined;
        setEpubLocation(word);
        if (message.type === 'ready') {
          setEpubReady(true);
          if (!checkpoint.current.lastReadAt || activeContext?.kind !== checkpoint.current.context?.kind
            || activeContext?.id !== checkpoint.current.context?.id || volume !== checkpoint.current.volumeId) {
            persist(checkpoint.current.percent, undefined, 0, word);
          }
        }
        else persist(progress, undefined, 0, word);
      }
    } catch { /* Ignore unrelated messages. */ }
  }

  function resizeText(delta: number) {
    const next = Math.max(0.85, Math.min(1.6, fontScale + delta));
    setFontScale(next);
    epub.current?.injectJavaScript(`window.LibrioTextSize?.(${next});true;`);
  }

  async function reconnect() {
    if (!recover || reconnecting) return;
    setReconnecting(true);
    try {
      if (await reconnectLocalBook(recover)) retry();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível recuperar o arquivo.');
    } finally {
      setReconnecting(false);
    }
  }

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/library', params: { offline } });
  }

  const textMode = source?.format === 'epub';
  const ready = !error && (textMode ? epubReady : total > 0);
  const statisticWork = useMemo(() => source?.work ? {
    id: source.work, title: source.title, format: source.format,
    context: activeContext ?? (volume ? { kind: 'volume' as const, id: 'remote-volume:' + volume } : undefined),
  } : undefined, [activeContext, source, volume]);
  const activity = useReadingActivity(statisticWork, ready, source?.account);
  useEffect(() => {
    if (!ready) return;
    if (textMode) activity.show(epubLocation, percent, percent >= 99.9);
    else if (displayedPage.current) activity.show(displayedPage.current, displayedPage.current / Math.max(1, total) * 100,
      displayedPage.current >= total);
  }, [activity, epubLocation, page, percent, ready, textMode, total]);
  const showControls = !rsvpActive && (controls || !ready);
  const immersive = ready && !showControls;
  const zones = useZonePreview(look.tapLayout, look.tapInverted, mode === 'manga');
  const scrollable = !textMode && mode === 'vertical';
  const scrollingOn = autoScrolling && scrollable && ready;
  // Reaching the kept place again, by any way, already is going back.
  const shownPlace = textMode ? epubStats.screen : page;
  if (origin && !origin.left && shownPlace !== origin.at) setOrigin({ ...origin, left: true });
  else if (origin?.left && shownPlace === origin.at) setOrigin(null);
  const position = textMode ? percent / 100 : page / Math.max(1, total);
  const displayPercent = Math.min(position >= 1 ? 100 : 99, Math.round(position * 100));
  const estimate = estimateRemaining(pace, position, source?.format ?? '', total, epubStats.words, epubStats.screens);
  const progressFacts: ProgressFacts = { position: textMode ? epubStats.screen : page, total: textMode ? epubStats.screens : total,
    percent: displayPercent, time: estimate.time, unit: textMode ? 'tela' : 'página' };
  const progressDetail = progressLabel(shownView(look.progressView, progressFacts), progressFacts);
  const canGoBack = page > 1 || !!chapters.previous;
  const canGoNext = page < total || !!chapters.next;
  const chapterBefore = textMode ? percent <= 1 && !!chapters.previous : page <= 1;
  const chapterAfter = textMode ? (percent >= 99 || epubStats.screens === 1) && !!chapters.next : page >= total;
  const presentedOnce = useRef(false);

  useEffect(() => {
    if (!ready || !source || presentedOnce.current) return;
    presentedOnce.current = true;
    const saved = checkpoint.current;
    const firstPosition = edge !== 'end' && (saved.percent === 0 || edge === 'start');
    const opening = { ...saved, hidden: false, lastReadAt: Date.now(),
      volumeId: volume ?? (context ? undefined : saved.volumeId), context: activeContext,
      ...(firstPosition ? { percent: displayPercent, page: textMode ? undefined : page, epubWord: edge === 'start' ? undefined : saved.epubWord } : {}) };
    checkpoint.current = opening;
    saveCheckpoint(source, opening, firstPosition && opening.percent !== saved.percent);
    const readingVolume = activeContext?.kind === 'volume' ? activeContext.id : volume ? 'remote-volume:' + volume : undefined;
    if (source.key && readingVolume) void recordVolumeAccess(source.account, readingVolume, opening.lastReadAt).catch(() => {});
  }, [activeContext, context, source, ready, displayPercent, page, textMode, edge, volume]);

  useEffect(() => {
    const book = source?.localBook;
    if (!ready || !comicIndex || !book) return;
    const controller = new AbortController();
    void comicIndex.getPage(1, controller.signal).then(({ uri: coverUri }) => {
      if (!controller.signal.aborted) return saveAutomaticCover(book, new File(coverUri));
    }).catch(() => {});
    return () => controller.abort();
  }, [source, comicIndex, ready]);

  useEffect(() => {
    if (ready && !rsvpActive && !lastReading.current) lastReading.current = { position, time: Date.now() };
  }, [ready, position, rsvpActive]);

  useEffect(() => {
    if (epubReady) epub.current?.injectJavaScript(`window.LibrioRsvpSettings?.(${JSON.stringify(rsvp)});true;`);
  }, [epubReady, rsvp]);

  useEffect(() => {
    if (!rsvpActive) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      epub.current?.injectJavaScript('window.LibrioRsvpClose?.();true;');
      return true;
    });
    return () => subscription.remove();
  }, [rsvpActive]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        lastReading.current = null;
        if (rsvpRunning.current) epub.current?.injectJavaScript('window.LibrioRsvpPause?.();true;');
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!epubReady) return;
    const palette = look.readingTheme === 'app' ? null : readingThemes[look.readingTheme];
    epub.current?.injectJavaScript(`window.LibrioReadingLook?.(${JSON.stringify(palette)},${readingWidths[look.readingMargin]},${JSON.stringify(look.readingAlign)});true;`);
  }, [epubReady, look.readingAlign, look.readingMargin, look.readingTheme]);

  useEffect(() => {
    if (epubReady) epub.current?.injectJavaScript(`window.LibrioTextStyle?.(${JSON.stringify(textFamilies[look.family])},${textLeadings[look.leading]});true;`);
  }, [epubReady, look.family, look.leading]);

  // Thumbnails come from the comic's own pages. A PDF has no page files to show.
  const loadPage = useMemo<LoadPage | undefined>(() => pages.length ? async (number) => pages[number - 1]
    : comicIndex ? (number, signal) => comicIndex.getPage(number, signal) : undefined, [comicIndex, pages]);
  const pdf = source?.format === 'pdf';
  const jumpToPassage = useCallback(() => {
    lastReading.current = null;
    setOrigin((current) => current ?? { at: epubStats.screen, left: false });
  }, [epubStats.screen]);
  const [mapping, setMapping] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [scrubbed, setScrubbed] = useState(false);
  const scrub = useCallback((active: boolean) => { setScrubbing(active); if (active) setScrubbed(true); }, []);
  const canGuide = canFindBalloons && !!source && !textMode && (!pdf || !!nativeMedia?.exportPdfPage);
  const guided = canGuide && ready && (look.balloons || look.panels) && mode !== 'vertical';
  const panelMode = guided && look.panels;
  const loadPdfPage = usePdfPages(pdf && (guided || mapping) ? source.file.uri : undefined);
  // As miniaturas têm a própria cópia do PDF, aberta só no primeiro toque na barra.
  const pdfThumbs = usePdfPages(pdf && scrubbed ? source.file.uri : undefined);
  const loadThumb = pdf ? (nativeMedia?.exportPdfPage ? pdfThumbs ?? noPage : undefined) : loadPage;
  const notes = useReadingNotes({ account: source?.account, work: source?.work, format: source?.format, ready, run: runEpub, page,
    loadPage: pdf ? loadPdfPage : loadPage, bottom: showControls ? bars.bottom : 0, onJump: jumpToPassage });
  // As páginas de um PDF só viram imagem enquanto as anotações estão abertas.
  if (mapping !== !!notes.showing) setMapping(!!notes.showing);
  // The controls hide by themselves, as on the desktop, unless a sheet is open or the reader turned it off.
  const holdControls = scrubbing || notes.active || adjusting || browsing || correcting || ending || !look.autoHide;
  useEffect(() => {
    if (!ready || !showControls || holdControls) return;
    const timer = setTimeout(() => setControls(false), 5000);
    return () => clearTimeout(timer);
  }, [holdControls, ready, setControls, showControls, touches]);
  const opened = useRef(false);
  useEffect(() => {
    if (!mark || !ready || !textMode || !notes.loaded || opened.current) return;
    opened.current = true;
    const target = notes.notebook.marks.find(({ id }) => id === mark);
    if (target) notes.go(target);
  }, [mark, notes, ready, textMode]);
  function toggleBalloons() {
    const on = !(guided && !panelMode);
    setLook({ balloons: on, panels: false });
    if (on && mode === 'vertical') changeMode('page');
  }
  function togglePanels() {
    const on = !panelMode;
    setLook({ panels: on, balloons: false });
    if (on && mode === 'vertical') changeMode('page');
  }
  const backdrop = textMode ? (look.readingTheme === 'app' ? colors.background : readingThemes[look.readingTheme].background) : backdrops[look.backdrop];
  const modePicker = <SegmentControl label="Modo de leitura" stretch value={mode} options={modes} onChange={changeMode} />;
  const balloonSettings = guided && !panelMode && <View style={{ gap: 4 }}>
    <Text style={s.meta}>Tamanho dos balões</Text>
    <View style={s.dockRow}>
    <View style={s.grow}><SegmentControl label="Tamanho dos balões" stretch value={look.balloonSize} options={balloonSizes}
      onChange={(balloonSize) => setLook({ balloonSize })} /></View>
    <IconButton icon="list-ordered" label="Corrigir os balões desta página" style={s.correct} color={colors.text}
      onPress={() => { setAdjusting(false); setCorrecting(true); }} />
    </View>
  </View>;
  const balloonSection = panelMode ? <Section title="Quadro a quadro">
    <Toggle label="Escurecer em volta" detail="O resto da página fica na sombra enquanto o quadro aparece." value={look.balloonShade}
      onChange={(balloonShade) => setLook({ balloonShade })} />
  </Section> : guided && <Section title="Balão">
    <Choice label="Destaque" value={look.balloonLook} onChange={(balloonLook) => setLook({ balloonLook })}
      options={(Object.keys(balloonLooks) as (keyof typeof balloonLooks)[]).map((value) => ({ value, label: balloonLooks[value] }))} />
    <Text style={s.meta}>{look.balloonLook === 'glow' ? 'Um brilho lilás acompanha o contorno do balão.'
      : 'Só uma faixa em volta do balão fica borrada. O resto da página continua nítido.'}</Text>
    <Toggle label="Escurecer em volta" detail="O resto da página fica na sombra enquanto o balão aparece." value={look.balloonShade}
      onChange={(balloonShade) => setLook({ balloonShade })} />
  </Section>;
  const footerView = look.progressView === 'chapter' ? 'time' : look.progressView;
  const autoScrollButton = scrollable && <LibraryButton label={scrollingOn ? 'Pausar a rolagem' : 'Rolagem automática'}
    icon={scrollingOn ? 'pause' : 'play'} variant="secondary"
    onPress={() => { const playing = !scrollingOn; setAutoScrolling(playing); if (playing) { setAdjusting(false); setControls(false); } }} />;
  const quickReading = epubStats.words > 0 && <LibraryButton label="Leitura rápida" icon="zap" variant="secondary"
    onPress={() => { setAdjusting(false); epub.current?.injectJavaScript('window.LibrioRsvpOpen?.();true;'); }} />;

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: ready && showControls ? colors.surface : ready ? backdrop : colors.background }]} edges={['top', 'right', 'bottom', 'left']}
      onTouchStart={() => { activity.interact(); if (showControls) setTouches((count) => count + 1); }}>
      <StatusBar style={appearance === 'dark' ? 'light' : 'dark'} hidden={immersive} />
      <View style={[s.canvas, { backgroundColor: backdrop }]}>
        {!error && source?.format === 'pdf' && (
          <PdfReader
            uri={source.file.uri}
            initialProgress={edge === 'start' ? 0 : edge === 'end' ? 100 : checkpoint.current.percent}
            initialPage={displayedPage.current ?? (edge ? undefined : checkpoint.current.page)}
            fade={fade}
            slide={slide}
            flip={flip}
            readingMode={mode}
            command={command}
            onPage={onPage}
            onTap={tapPage}
            onStep={go}
            onError={() => setError('O PDF não pôde ser renderizado. Confira se ele está completo e sem senha.')}
          />
        )}
        {!error && (pages.length > 0 || comicIndex) && (
          <ComicReader pages={pages} index={comicIndex} page={page} pending={requestedPage.current}
            autoScroll={{ playing: scrollingOn, speed: look.scrollSpeed, onStop: () => setAutoScrolling(false) }}
            mode={needsComicLayout ? 'page' : mode} command={command} fade={fade} slide={slide} flip={flip} hasPrevious={!!chapters.previous} hasNext={!!chapters.next}
            onPage={onPage} onTap={tapPage} onStep={go} onChapter={crossChapter}
            onError={() => setError('Não foi possível exibir uma das páginas deste quadrinho.')} />
        )}
        {!error && source?.format === 'cbr' && directory && !pages.length && (
          <RarExtractor file={source.file} directory={directory} onComplete={(found) => showComic(found, source.localBook)} onStatus={setStatus} onError={setError} />
        )}
        {ready && look.dim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 1, backgroundColor: '#000', opacity: look.dim }]} />}
        {ready && zones.shown && !guided && !textMode && mode !== 'vertical' && (
          <TapZonesOverlay layout={look.tapLayout} inverted={look.tapInverted} rtl={mode === 'manga'} />
        )}
        {guided && (
          <BalloonLayer shade={look.balloonShade} look={look.balloonLook} panels={panelMode} page={page} total={total} manga={mode === 'manga'} scale={panelMode ? 20 : balloonScales[look.balloonSize]} work={source.work || source.key || undefined}
            load={pdf ? loadPdfPage : loadPage} controls={showControls} bars={bars} reducedMotion={reducedMotion} key={panelMode ? 'panels' : 'balloons'}
            editing={correcting} onEdited={() => setCorrecting(false)}
            isTurning={() => moving.current || requestedPage.current !== null} onControls={setControls}
            onStep={(direction) => { if (direction === 1 && page === total && !chapters.next) setControls(true); else go(direction); }} />
        )}
        {!error && textMode && !!html && (
          <View style={s.web}>
          <WebView<object>
            ref={epub}
            source={epubSource}
            injectedJavaScriptBeforeContentLoaded={epubTheme}
            onLoadEnd={() => epub.current?.injectJavaScript(epubTheme)}
            style={s.web}
            originWhitelist={['*']}
            allowFileAccess={false}
            setBuiltInZoomControls
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={({ url }) => url === 'about:blank' || url.startsWith('about:blank#')}
            onError={() => setError('Não foi possível exibir este EPUB.')}
            onRenderProcessGone={() => setError('O leitor de EPUB foi interrompido. Tente novamente.')}
            onMessage={onEpubMessage}
          />
          </View>
        )}
        {(!ready || error) && (
          <View style={s.messageLayer}>
            {error ? (
              <View style={s.message}>
                <Wizard mood="angry" size={132} />
                <Text accessibilityRole="header" style={s.messageTitle}>Não foi possível abrir</Text>
                <Text style={s.messageCopy}>{error}</Text>
                <Action disabled={reconnecting} title={recover ? 'Selecionar arquivo original' : 'Tentar novamente'} onPress={recover ? () => void reconnect() : retry} />
                <Action title="Voltar" quiet onPress={back} />
              </View>
            ) : (
              <OpeningIndicator label={status} title={source?.title} />
            )}
          </View>
        )}
        {showControls && (
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(140)} exiting={reducedMotion ? undefined : FadeOut.duration(120)} style={s.header}
            onLayout={({ nativeEvent: { layout: { height } } }) => setBars((current) => ({ ...current, top: height }))}>
            <View style={s.headerContent}>
            <IconButton icon="arrow-left" label="Voltar à estante" onPress={back} />
            <View style={s.titleGroup}>
              <Text accessibilityRole="header" style={s.title} numberOfLines={1}>{source?.title ?? recover?.name ?? 'Leitor'}</Text>
              {source && (
                <Text numberOfLines={1} style={s.meta}>
                  {source.format.toUpperCase()} · {chapters.count > 1 ? `Capítulo ${chapters.index + 1} de ${chapters.count}` : source.onDevice ? 'No aparelho' : 'Nuvem'}
                </Text>
              )}
            </View>
            {roomy && notes.available && ready && <>
              <IconButton icon="notebook-pen" label="Anotações e personagens" onPress={() => notes.show(textMode ? 'marks' : 'characters')} />
              <IconButton icon="map" label="Mapas salvos" onPress={() => notes.show('maps')} />
            </>}
            {canGuide && ready && <IconButton icon="frame" label={panelMode ? 'Desligar o quadro a quadro' : 'Ler quadro a quadro'} onPress={togglePanels}
              color={panelMode ? colors.accent : undefined} style={panelMode && { backgroundColor: colors.accentSoft }} />}
            {canGuide && ready && <IconButton icon="message-circle" label={guided && !panelMode ? 'Desligar o modo balões' : 'Ler balão por balão'} onPress={toggleBalloons}
              color={guided && !panelMode ? colors.accent : undefined} style={guided && !panelMode && { backgroundColor: colors.accentSoft }} />}
            {loadPage && ready && <IconButton icon="layout-grid" label="Ver todas as páginas" onPress={() => setBrowsing(true)} />}
            <IconButton icon="settings" label={ready ? 'Ajustes da leitura' : 'Preferências de leitura'} onPress={() => ready ? setAdjusting(true) : openPreferences()} />
            </View>
          </Animated.View>
        )}
        {ready && showControls && (
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(140)} exiting={reducedMotion ? undefined : FadeOut.duration(120)} style={s.dock}
            onLayout={({ nativeEvent: { layout: { height } } }) => setBars((current) => ({ ...current, bottom: height }))}>
            <View style={[s.dockContent, short && s.dockShort]}>
            {textMode && (chapterBefore || chapterAfter) && (
              <View style={s.chapterActions}>
                {chapterBefore && <Action style={s.grow} title="Capítulo anterior" quiet onPress={() => crossChapter(-1)} />}
                {chapterAfter && <Action style={s.grow} title="Próximo capítulo" onPress={() => crossChapter(1)} />}
              </View>
            )}
            {needsComicLayout && <Text style={s.meta} accessibilityLiveRegion="polite">Preparando a rolagem…</Text>}
            <View style={short && s.grow}>
            <ReadingProgress page={textMode ? epubStats.screen : page} total={textMode ? epubStats.screens : total}
              screen={textMode} reversed={!textMode && mode === 'manga'} load={loadThumb} onScrub={scrub} requested={textMode ? undefined : requestedPage.current} onSelect={jumpToPage}
              marks={textMode ? epubMarks : undefined} />
            </View>
            {/* In manga the next page is on the left, so the buttons trade places with it. */}
            <View style={[s.dockRow, short && s.dockRowShort, !textMode && mode === 'manga' && s.dockRowManga]}>
              {textMode ? (
                <IconButton icon="a-arrow-down" size={24} style={s.step} label="Diminuir fonte" onPress={() => resizeText(-0.1)} disabled={fontScale <= 0.85} />
              ) : (
                <IconButton label={chapterBefore && canGoBack ? 'Capítulo anterior' : 'Página anterior'} size={26} style={s.step} color={colors.text}
                  icon={chapterBefore && canGoBack ? 'list-start' : mode === 'manga' ? 'chevron-right' : 'chevron-left'}
                  onPress={() => go(-1)} disabled={!canGoBack} />
              )}
              <PagePicker page={textMode ? epubStats.screen : page} total={textMode ? epubStats.screens : total} screen={textMode} onSelect={jumpToPage}
                detail={progressDetail} onDetail={() => setLook({ progressView: nextView(shownView(look.progressView, progressFacts), progressFacts) })} />
              {textMode ? (
                <IconButton icon="a-arrow-up" size={24} style={s.step} label="Aumentar fonte" onPress={() => resizeText(0.1)} disabled={fontScale >= 1.6} />
              ) : (
                <IconButton label={chapterAfter && canGoNext ? 'Próximo capítulo' : 'Próxima página'} size={26} style={s.step} color={colors.text}
                  icon={chapterAfter && canGoNext ? 'list-end' : mode === 'manga' ? 'chevron-left' : 'chevron-right'}
                  onPress={() => go(1)} disabled={!canGoNext} />
              )}
            </View>
            {!short && balloonSettings}
            {!short && (textMode ? quickReading : modePicker)}
            {!short && autoScrollButton}
            {!roomy && notes.available && <View style={s.dockRow}>
              <LibraryButton label="Anotações" accessibleName="Anotações e personagens" icon="notebook-pen" variant="secondary" style={s.grow} onPress={() => notes.show(textMode ? 'marks' : 'characters')} />
              <LibraryButton label="Mapas" accessibleName="Mapas salvos" icon="map" variant="secondary" style={s.grow} onPress={() => notes.show('maps')} />
            </View>}
            </View>
          </Animated.View>
        )}
        {ready && origin && shownPlace !== origin.at && !ending && (
          <ReturnSpot label={`Voltar à ${textMode ? 'tela' : 'pág.'} ${origin.at}`} page={origin.at} load={textMode ? undefined : loadPage}
            bottom={showControls ? bars.bottom : 0} onReturn={() => { const at = origin.at; setOrigin(null); jumpToPage(at); }}
            onDismiss={() => setOrigin(null)} />
        )}
        {ready && ending && (
          <ChapterEnd index={chapters.index} count={chapters.count} bottom={0}
            onNext={() => { setEnding(false); crossChapter(1); }} onStay={() => setEnding(false)} />
        )}
        {ready && !rsvpActive && notes.layer}
        {loadPage && <PageGrid page={page} total={total} visible={browsing && ready} load={loadPage} onClose={() => setBrowsing(false)}
          onPick={(next) => { setBrowsing(false); jumpToPage(next); }} />}
        <AppSheet title="Ajustes da leitura" visible={adjusting && ready} onClose={() => setAdjusting(false)}>
          {short && (textMode ? quickReading : modePicker)}
          {short && autoScrollButton}
          {short && balloonSettings}
          {textMode ? <Section title="Texto">
            <Choice label="Fonte" value={look.family} onChange={(family) => setLook({ family })}
              options={[{ value: 'serif', label: 'Serifada' }, { value: 'sans', label: 'Sem serifa' }]} />
            <Choice label="Entrelinha" value={look.leading} onChange={(leading) => setLook({ leading })}
              options={[{ value: 'compact', label: 'Compacta' }, { value: 'normal', label: 'Normal' }, { value: 'wide', label: 'Ampla' }]} />
            <View style={{ gap: 6 }}>
              <Text style={[libraryType.label, { color: colors.secondary }]}>Tema da página</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="Tema da página" style={s.themes}>
                {readingThemeList.map((value) => {
                  const palette = value === 'app' ? undefined : readingThemes[value];
                  const selected = look.readingTheme === value;
                  return <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setLook({ readingTheme: value })}
                    style={[s.theme, { backgroundColor: palette?.background ?? colors.inset, borderColor: selected ? colors.accent : colors.controlBorder },
                      selected && s.themeSelected]}>
                    <Text style={[libraryType.label, { color: palette?.heading ?? colors.text }]}>{readingThemeLabels[value]}</Text>
                  </Pressable>;
                })}
              </View>
            </View>
            <Choice label="Margens" value={look.readingMargin} onChange={(readingMargin) => setLook({ readingMargin })}
              options={[{ value: 'small', label: 'Estreitas' }, { value: 'normal', label: 'Normais' }, { value: 'large', label: 'Largas' }]} />
            <Choice label="Alinhamento" value={look.readingAlign} onChange={(readingAlign) => setLook({ readingAlign })}
              options={[{ value: 'start', label: 'À esquerda' }, { value: 'justify', label: 'Justificado' }]} />
            <LibraryButton label="Voltar ao padrão" icon="rotate-ccw" variant="quiet" onPress={() => {
              setLook({ family: 'serif', leading: 'normal', readingTheme: 'app', readingMargin: 'normal', readingAlign: 'start' });
              resizeText(1 - fontScale);
            }} />
          </Section> : <>
            <Section title="Página">
              <Choice label="Troca de página" value={turn} onChange={(value) => setTurn(value)}
                options={pageTurns.map((value) => ({ value, label: pageTurnLabels[value] }))} />
              {reducedMotion && <Text style={s.meta}>Reduzir movimento está ativo no aparelho, então as páginas trocam sem animação.</Text>}
              <Choice label="Fundo" value={look.backdrop} onChange={(backdrop) => setLook({ backdrop })}
                options={[{ value: 'ink', label: 'Nanquim' }, { value: 'black', label: 'Preto' }, { value: 'paper', label: 'Papel' }]} />
              {scrollable && <Choice label="Velocidade da rolagem automática" value={nearest(look.scrollSpeed, speedSteps)} options={speedSteps}
                onChange={(value) => setLook({ scrollSpeed: Number(value) })} />}
            </Section>
            {balloonSection}
            {mode !== 'vertical' && <Section title="Toques">
              <Choice label="Toques na página" value={look.tapLayout}
                onChange={(tapLayout) => { setLook({ tapLayout }); zones.show(); }}
                options={tapLayouts.map((value) => ({ value, label: tapLayoutLabels[value] }))} />
              <Toggle label="Inverter voltar e avançar" value={look.tapInverted}
                onChange={(tapInverted) => { setLook({ tapInverted }); zones.show(); }} />
            </Section>}
          </>}
          <Section title="Tela">
            <Choice label="Escurecer a tela" value={nearest(look.dim, dimSteps)} options={dimSteps}
              onChange={(value) => setLook({ dim: Number(value) })} />
            <Choice label="Tema" value={appearance} onChange={setPreference}
              options={[{ value: 'dark', label: 'Escuro' }, { value: 'light', label: 'Claro' }]} />
          </Section>
          <Section title="Rodapé">
            <Choice label="Mostrar" value={footerView} onChange={(progressView) => setLook({ progressView })} options={footerViews} />
            <Text style={s.meta}>{footerView !== 'time' ? 'Um toque no rodapé troca entre o tempo, o que falta e a porcentagem.'
              : estimate.basis === 'Ritmo médio' ? 'O tempo restante usa um ritmo médio até conhecer o seu.'
              : 'O tempo restante é calculado pelo seu ritmo de leitura.'}</Text>
          </Section>
          <Section title="Comportamento">
            <Toggle label="Esconder os controles sozinho" value={look.autoHide} onChange={(autoHide) => setLook({ autoHide })} />
            {(chapters.count > 1 || !!chapters.next) && <Toggle label="Avisar antes do próximo capítulo" value={look.betweenChapters}
              onChange={(betweenChapters) => setLook({ betweenChapters })} />}
            <LibraryButton label="Ocultar controles" icon="maximize" variant="quiet" onPress={() => { setAdjusting(false); setControls(false); }} />
          </Section>
        </AppSheet>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themedStyles(colors => StyleSheet.create({
  screen: { flex: 1 },
  canvas: { flex: 1, position: 'relative' },
  web: { flex: 1, backgroundColor: colors.background },
  // Glass: the bars let the page show through them, as the desktop does.
  header: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2,
    backgroundColor: colors.surface + 'E0', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  headerContent: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, alignSelf: 'center', width: '100%', maxWidth: 1240 },
  titleGroup: { flex: 1 },
  title: { color: colors.text, fontSize: 16, lineHeight: 20, fontWeight: '800', letterSpacing: -0.2 },
  meta: { color: colors.secondary, fontSize: 13, lineHeight: 18 },
  dock: {
    position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 2,
    backgroundColor: colors.surface + 'E6', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  dockContent: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 2, paddingBottom: 12, gap: 8 },
  dockShort: { maxWidth: 1240, flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 },
  dockRowShort: { width: 320 },
  dockRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  step: { width: 56, backgroundColor: colors.inset, borderRadius: 16 },
  dockRowManga: { flexDirection: 'row-reverse' },
  chapterActions: { flexDirection: 'row', gap: 8, paddingTop: 10, paddingHorizontal: 8 },
  grow: { flex: 1 },
  correct: { backgroundColor: colors.inset, borderRadius: 14 },
  themes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  theme: { flexBasis: '30%', flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 6 },
  themeSelected: { borderWidth: 2 },
  messageLayer: { ...StyleSheet.absoluteFill, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 },
  message: { gap: 12, width: '100%', maxWidth: 420, alignItems: 'center', paddingVertical: 18 },
  messageTitle: { color: colors.text, fontSize: 25, fontWeight: '800', textAlign: 'center' },
  messageCopy: { color: colors.muted, fontSize: 15, lineHeight: 23, textAlign: 'center' },
}));
