import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PixelRatio, Platform, StyleSheet, View } from 'react-native';
import Pdf, { type PdfRef } from 'react-native-pdf';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useReaderSettings } from './ReaderSettings';
import { backdrops } from '../lib/readerLook';
import { useLibraryTheme } from '../design/libraryTheme';
import { pageTransition, pageTransitionMs, type PageCommand } from '../lib/pageNavigation';
import { positionInChapter, type ChapterDirection } from '../lib/chapterNavigation';

export type ReadingMode = 'page' | 'manga' | 'vertical';
export type PdfReaderProps = {
  uri: string;
  initialProgress: number;
  initialPage?: number;
  fade: boolean;
  slide: boolean;
  /** Folhear: the leaving page turns on its spine. Only the paged reader uses it. */
  flip?: boolean;
  readingMode: ReadingMode;
  command: PageCommand | null;
  onPage: (current: number, total: number) => void;
  onTap: (x: number, width: number) => void;
  onStep: (direction: ChapterDirection) => void;
  onError: () => void;
};

export default function PdfReader(props: PdfReaderProps) {
  return <PdfDocument key={`${props.uri}-${props.readingMode}`} {...props} />;
}

function PdfDocument({ uri, initialProgress, initialPage, readingMode, command, fade, slide: slidePreference, flip, onPage, onTap, onError }: PdfReaderProps) {
  // This fallback has no leaf to turn, so Folhear slides instead.
  const slide = slidePreference || !!flip;
  const { colors } = useLibraryTheme();
  const { look } = useReaderSettings();
  const pdf = useRef<PdfRef>(null);
  const source = useMemo(() => ({ uri }), [uri]);
  const start = useRef({ page: initialPage, progress: initialProgress });
  const waitingFor = useRef<number | null>(null);
  const totalPages = useRef(0);
  const lastCommand = useRef<PageCommand | null>(null);
  const lastPage = useRef<number | null>(null);
  const zoom = useRef(1);
  const [width, setWidth] = useState(0);
  const motion = useSharedValue({ fade: false, direction: 0 });
  const progress = useSharedValue(1);
  const transitionStyle = useAnimatedStyle(() => ({
    opacity: fade && motion.value.fade ? 0.45 + 0.55 * progress.value : 1,
    transform: [{ translateX: slide ? motion.value.direction * width * (1 - progress.value) : 0 }],
  }));
  const vertical = readingMode === 'vertical';
  const reversed = readingMode === 'manga' && Platform.OS === 'android';
  const mapPage = useCallback((current: number, total: number) => reversed ? total - current + 1 : current, [reversed]);

  useEffect(() => {
    if (totalPages.current && command && command !== lastCommand.current) {
      lastCommand.current = command;
      const nativePage = mapPage(command.page, totalPages.current);
      waitingFor.current = nativePage;
      pdf.current?.setPage(nativePage);
    }
  }, [command, mapPage]);

  function display(current: number, total: number, kind?: PageCommand['kind']) {
    const transition = pageTransition(lastPage.current ?? 0, current, kind, slide && !vertical, fade && (!vertical || kind !== undefined));
    if (transition.slide || transition.fade) {
      motion.set({ fade: transition.fade, direction: transition.slide ? transition.direction * (readingMode === 'manga' ? -1 : 1) : 0 });
      progress.set(0);
      progress.set(withTiming(1, { duration: pageTransitionMs }));
    }
    lastPage.current = current;
    onPage(current, total);
  }

  return (
    <View style={styles.root} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <Animated.View style={[styles.root, transitionStyle]}>
      <Pdf
        ref={pdf}
        source={source}
        style={[styles.pdf, { backgroundColor: backdrops[look.backdrop] }]}
        trustAllCerts={false}
        enableDoubleTapZoom
        minScale={1}
        maxScale={4}
        enablePaging={!vertical}
        horizontal={!vertical}
        enableRTL={readingMode === 'manga'}
        fitPolicy={vertical ? 0 : 2}
        renderActivityIndicator={() => <ActivityIndicator color={colors.accent} />}
        onLoadComplete={(total) => {
          const commandPending = command && (command !== lastCommand.current || waitingFor.current !== null);
          const resume = commandPending ? command.page : lastPage.current ?? start.current.page;
          const target = positionInChapter(total, resume, start.current.progress);
          totalPages.current = total;
          lastCommand.current = command;
          const nativePage = mapPage(target, total);
          waitingFor.current = nativePage;
          if (nativePage !== 1) pdf.current?.setPage(nativePage);
        }}
        onPageChanged={(current, total) => {
          if (!totalPages.current || (waitingFor.current !== null && current !== waitingFor.current)) return;
          const kind = waitingFor.current !== null ? lastCommand.current?.kind : undefined;
          waitingFor.current = null;
          display(mapPage(current, total), total, kind);
        }}
        onScaleChanged={(scale) => { zoom.current = scale; }}
        onPageSingleTap={(_page, x) => {
          const position = Platform.OS === 'android' ? x / PixelRatio.get() : x;
          onTap(zoom.current > 1.03 ? width / 2 : position, width);
        }}
        onError={onError}
      />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 }, pdf: { flex: 1 },
});
