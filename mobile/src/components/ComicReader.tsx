import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type FlatList, Image, PixelRatio, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FlatList as GestureFlatList, type NativeGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Lucide } from '@react-native-vector-icons/lucide';
import type { IndexedComic, ReaderPage } from '../lib/reader';
import type { ChapterDirection } from '../lib/chapterNavigation';
import { useLibraryTheme } from '../design/libraryTheme';
import type { ReadingMode } from './PdfReader';
import { ZoomableComicPage } from './ZoomableComicPage';
import { PagedReader } from './PagedReader';
import { pageTransition, pageTransitionMs, type PageCommand } from '../lib/pageNavigation';

type Props = {
  pages: ReaderPage[];
  index?: IndexedComic;
  page: number;
  pending?: number | null;
  command: PageCommand | null;
  mode: ReadingMode;
  fade: boolean;
  slide: boolean;
  /** Folhear, in the paged modes. */
  flip?: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onPage: (page: number, count: number) => void;
  onTap: (x: number, width: number, y?: number, height?: number) => void;
  onChapter: (direction: ChapterDirection) => void;
  onStep: (direction: ChapterDirection) => void;
  onError: () => void;
  /** Auto scroll in the scroll mode. A drag pauses it, the end of the work stops it. */
  autoScroll?: { playing: boolean; speed: number; onStop: () => void };
};

type Item = { image: ReaderPage; number: number } | { direction: ChapterDirection };

export default function ComicReader(props: Props) {
  if (props.mode !== 'vertical') {
    return (
      <PagedReader count={props.index?.count ?? props.pages.length} initialPage={props.page} command={props.command}
        manga={props.mode === 'manga'} fade={props.fade} slide={props.slide} flip={props.flip}
        preview={(page) => props.pages[page - 1]?.uri}
        onPage={props.onPage} onTap={props.onTap} onStep={props.onStep} onError={props.onError}
        renderPage={({ page, resolution, width, height, onReady, onError }) => (
          <PagedComicImage page={page} image={props.pages[page - 1]} index={props.index} sharpen={resolution > 1}
            {...{ width, height, onReady, onError }} />
        )} />
    );
  }
  return <ContinuousComic {...props} />;
}

function PagedComicImage({ page, image, index, sharpen, width, height, onReady, onError }: {
  page: number; image?: ReaderPage; index?: IndexedComic; sharpen: boolean; width: number; height: number;
  onReady: (ratio: number) => void; onError: () => void;
}) {
  const [extracted, setExtracted] = useState<ReaderPage>();
  const [refined, setRefined] = useState(false);
  const reportError = useRef(onError);
  useLayoutEffect(() => { reportError.current = onError; }, [onError]);
  useEffect(() => {
    if (!index || image) return;
    const controller = new AbortController();
    void index.getPage(page, controller.signal).then((result) => {
      if (!controller.signal.aborted) setExtracted(result);
    }).catch(() => { if (!controller.signal.aborted) reportError.current(); });
    return () => controller.abort();
  }, [image, index, page]);
  const density = PixelRatio.get();
  const multiplier = Math.min(3, 4096 / (Math.max(width, height) * density),
    Math.sqrt(6_000_000 / (width * height * density * density)));
  const refine = sharpen && multiplier >= 1.65 && Platform.OS === 'android';
  const source = image ?? extracted;

  if (!source) return null;

  return (
    <>
      <ComicImage image={source} onReady={onReady} onError={onError} />
      {refine && <Image accessible={false} source={{ uri: source.uri }} resizeMode="contain" resizeMethod="resize"
        resizeMultiplier={multiplier} fadeDuration={0} onLoadStart={() => setRefined(false)} onLoad={() => setRefined(true)}
        style={[StyleSheet.absoluteFill, !refined && { opacity: 0 }]} />}
    </>
  );
}

function ComicImage({ image, onReady, onError, onDispose }: {
  image: ReaderPage; onReady: (ratio: number) => void; onError: () => void; onDispose?: () => void;
}) {
  const dispose = useRef(onDispose);
  useEffect(() => {
    const cleanup = dispose.current;
    return () => cleanup?.();
  }, [image.uri]);
  // Fresco downscales large local sources before attaching the decoded frame.
  return <Image accessible={false} source={{ uri: image.uri }} resizeMode="contain" resizeMethod="resize" resizeMultiplier={1.5}
    fadeDuration={0} onLoad={({ nativeEvent: { source } }) => onReady(source?.width > 0 && source.height > 0
      ? source.width / source.height : image.aspectRatio)} onError={onError} style={StyleSheet.absoluteFill} />;
}

function ContinuousComic(props: Props) {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  return (
    <View style={s.canvas} onLayout={({ nativeEvent: { layout: { width, height } } }) =>
      setViewport((previous) => previous.width === width && previous.height === height ? previous : { width, height })
    }>
      {viewport.width > 0 && viewport.height > 0 && (
        <ComicList key={`${viewport.width}-${viewport.height}`} {...props} {...viewport} />
      )}
    </View>
  );
}

function ComicList({ pages, page, pending, command, fade, slide, hasPrevious, hasNext, onPage, onTap, onChapter, onError, autoScroll, width, height }: Props & { width: number; height: number }) {
  const { colors } = useLibraryTheme();
  const list = useRef<FlatList<Item>>(null);
  const [startPage] = useState(pending ?? page);
  const startIndex = Number(hasPrevious) + startPage - 1;
  const lastCommand = useRef(command);
  const touched = useRef(false);
  const requestedPage = useRef<number | null>(startPage);
  const visible = useRef<number | null>(startPage);
  const loadedImages = useRef(new Set<number>());
  const lastPresented = useRef(0);
  const [scrollGesture, setScrollGesture] = useState<NativeGesture>();
  const [zoomed, setZoomed] = useState(false);
  const scrollEnabled = useSharedValue(true);
  const zoomOwner = useSharedValue(0);
  const opacity = useSharedValue(1);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade ? opacity.value : 1 }));

  const data = useMemo<Item[]>(() => {
    const items: Item[] = pages.map((image, index) => ({ image, number: index + 1 }));
    if (hasPrevious) items.unshift({ direction: -1 });
    if (hasNext) items.push({ direction: 1 });
    return items;
  }, [hasNext, hasPrevious, pages]);

  const callbacks = useRef({ onPage, onChapter, data, fade, count: pages.length });
  useLayoutEffect(() => { callbacks.current = { onPage, onChapter, data, fade, count: pages.length }; }, [data, fade, onChapter, onPage, pages.length]);
  const display = useCallback((page: number) => {
    const { fade, onPage, count } = callbacks.current;
    const motion = pageTransition(lastPresented.current, page, undefined, false, fade && requestedPage.current !== null);
    requestedPage.current = null;
    lastPresented.current = page;
    if (motion.fade) {
      opacity.set(0.45);
      opacity.set(withTiming(1, { duration: pageTransitionMs }));
    }
    onPage(page, count);
  }, [opacity]);
  const imageWidth = Math.min(width, 1040);
  const layouts = useMemo(() => {
    const frames: { index: number; offset: number; length: number }[] = [];
    let offset = 0;
    for (const [index, item] of data.entries()) {
      const imageHeight = 'image' in item ? Math.ceil(imageWidth / item.image.aspectRatio) + 3 : height;
      const atChapterEdge = 'image' in item && ((item.number === 1 && hasPrevious) || (item.number === pages.length && hasNext));
      const length = Math.max(imageHeight, atChapterEdge ? height : 0);
      frames.push({ index, offset, length });
      offset += length;
    }
    return frames;
  }, [data, hasNext, hasPrevious, height, imageWidth, pages.length]);

  // Starts where the list opens, so the first frame of auto scroll does not jump to the top.
  const offset = useRef(layouts[startIndex]?.offset ?? 0);
  const playing = !!autoScroll?.playing && !zoomed;
  const scrollSpeed = autoScroll?.speed ?? 0;
  const stopScroll = useRef(autoScroll?.onStop);
  useLayoutEffect(() => { stopScroll.current = autoScroll?.onStop; });
  const contentLength = layouts.length ? layouts[layouts.length - 1].offset + layouts[layouts.length - 1].length : 0;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = Date.now();
    const tick = () => {
      const now = Date.now();
      // A frame that took long, like after the screen turned off, does not skip a whole page.
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      const end = contentLength - height;
      offset.current = Math.min(end, offset.current + scrollSpeed * elapsed);
      list.current?.scrollToOffset({ offset: offset.current, animated: false });
      if (offset.current >= end - 1) {
        stopScroll.current?.();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [contentLength, height, playing, scrollSpeed]);

  const [viewabilityConfig] = useState({ viewAreaCoveragePercentThreshold: 51 });
  const [onViewableItemsChanged] = useState(() => ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    if (!scrollEnabled.value) return;
    const requested = requestedPage.current;
    const index = requested === null ? viewableItems[0]?.index : viewableItems.find(({ index }) => {
      const item = index != null ? callbacks.current.data[index] : undefined;
      return item && 'image' in item && item.number === requested;
    })?.index;
    const item = index != null ? callbacks.current.data[index] : undefined;
    if (!item) return;
    if ('image' in item) {
      if (requestedPage.current !== null && requestedPage.current !== item.number) return;
      visible.current = item.number;
      if (loadedImages.current.has(item.number)) display(item.number);
    } else if (touched.current) callbacks.current.onChapter(item.direction);
  });

  useEffect(() => {
    if (!command || command === lastCommand.current) return;
    lastCommand.current = command;
    touched.current = false;
    requestedPage.current = command.page;
    setZoomed(false);
    zoomOwner.set(0);
    scrollEnabled.set(true);
    const index = Number(hasPrevious) + command.page - 1;
    const offset = layouts[index]?.offset;
    if (offset === undefined) return;
    list.current?.scrollToOffset({ offset, animated: slide && command.kind === 'step' });
  }, [command, hasPrevious, layouts, scrollEnabled, slide, zoomOwner]);

  return (
    <Animated.View style={[s.canvas, fadeStyle]}>
    <GestureFlatList<Item>
      ref={list}
      enabled={scrollEnabled}
      scrollEnabled={!zoomed}
      onGestureUpdate_CAN_CAUSE_INFINITE_RERENDER={setScrollGesture}
      style={s.canvas}
      data={data}
      keyExtractor={(item) => 'image' in item ? item.image.uri : `chapter-${item.direction}`}
      initialScrollIndex={startIndex}
      getItemLayout={(_, index) => layouts[index]}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      initialNumToRender={3}
      maxToRenderPerBatch={4}
      windowSize={5}
      viewabilityConfig={viewabilityConfig}
      onViewableItemsChanged={onViewableItemsChanged}
      onScroll={({ nativeEvent }) => { offset.current = nativeEvent.contentOffset.y; }}
      scrollEventThrottle={32}
      onScrollBeginDrag={() => {
        if (playing) stopScroll.current?.();
        if (zoomed) return;
        touched.current = true;
        requestedPage.current = null;
        list.current?.recordInteraction();
      }}
      renderItem={({ item, index }) => {
        const frame = { width: imageWidth, height: layouts[index].length };
        if ('direction' in item) {
          const before = item.direction === -1;
          const label = before ? 'Capítulo anterior' : 'Próximo capítulo';
          return (
            <Pressable accessibilityRole="button" accessibilityLabel={label} style={[s.transition, { backgroundColor: colors.surface }, frame]} onPress={() => onChapter(item.direction)}>
              <Lucide name={before ? 'list-start' : 'list-end'} color={colors.accent} size={27} accessible={false} />
              <Text style={[s.transitionText, { color: colors.text }]}>{label}</Text>
            </Pressable>
          );
        }
        return (
          <ZoomableComicPage aspectRatio={item.image.aspectRatio} number={item.number} {...frame} vertical
            onTap={onTap} onZoomChange={setZoomed} zoomed={zoomed} zoomOwner={zoomOwner}
            scrollEnabled={scrollEnabled} scrollGesture={scrollGesture}>
            <ComicImage image={item.image} onReady={() => {
              loadedImages.current.add(item.number);
              if (visible.current === item.number && (requestedPage.current === null || requestedPage.current === item.number)) {
                display(item.number);
              }
            }} onError={() => { if ((requestedPage.current ?? visible.current) === item.number) onError(); }}
              onDispose={() => { loadedImages.current.delete(item.number); }} />
          </ZoomableComicPage>
        );
      }}
    />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  canvas: { flex: 1 },
  transition: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: 12 },
  transitionText: { fontSize: 15, fontWeight: '800' },
});
