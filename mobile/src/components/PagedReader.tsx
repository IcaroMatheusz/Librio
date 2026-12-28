import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useLibraryTheme } from '../design/libraryTheme';
import type { ChapterDirection } from '../lib/chapterNavigation';
import { pageFlipMs, pageTransition, pageTransitionMs, residentPages, type PageCommand } from '../lib/pageNavigation';
import { PageRing } from './Loading';
import { ZoomableComicPage } from './ZoomableComicPage';

type PageContent = {
  page: number;
  resolution: number;
  width: number;
  height: number;
  onReady: (aspectRatio: number) => void;
  onError: () => void;
};

type Props = {
  count: number; initialPage: number; command: PageCommand | null; manga: boolean;
  fade: boolean; slide: boolean;
  /** Folhear: the page that leaves turns on the spine and shows the next one under it. */
  flip?: boolean;
  /** A page file already on the device, shown blurred while that page gets ready. */
  preview?: (page: number) => string | undefined;
  onPage: (page: number, total: number) => void;
  onTap: (x: number, width: number, y?: number, height?: number) => void;
  onStep: (direction: ChapterDirection) => void;
  onError: () => void;
  renderPage: (content: PageContent) => ReactNode;
};

type Presentation = { id: number; page: number; outgoing: number; direction: number; slide: boolean; fade: boolean; flip: boolean };
const initialPresentation: Presentation = { id: 0, page: 0, outgoing: 0, direction: 1, slide: false, fade: false, flip: false };
const timing = { duration: pageTransitionMs, easing: Easing.out(Easing.cubic) };
// The leaf speeds up as it lifts, like paper let go.
const flipTiming = { duration: pageFlipMs, easing: Easing.bezier(0.45, 0, 0.7, 0.55) };

export function PagedReader({ count, initialPage, command, manga, fade, slide, flip = false, preview, onPage, onTap, onStep, onError, renderPage }: Props) {
  const { colors } = useLibraryTheme();
  const [start] = useState(initialPage);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [presentation, present] = useState(initialPresentation);
  const [prepared, setPrepared] = useState<Record<number, number>>({});
  const [zoom, setZoom] = useState({ id: 0, scale: 1 });
  const zoomOwner = useSharedValue(0);
  const scrollEnabled = useSharedValue(true);
  const progress = useSharedValue(1);
  const animationId = useSharedValue(0);
  const target = command?.page ?? start;
  const { id, page, direction } = presentation;
  const animateSlide = presentation.slide && slide;
  const animateFade = presentation.fade && fade;
  const animateFlip = presentation.flip && flip;
  const outgoing = animateSlide || animateFade || animateFlip ? presentation.outgoing : 0;
  const slots = residentPages(page, target, outgoing, direction, count, Boolean(prepared[page + direction]));
  const pageReady = prepared[target];
  const notified = useRef(0);

  if (pageReady > 0 && target !== page) {
    const transition = pageTransition(page, target, command?.kind, slide, fade, flip);
    present({ id: id + 1, page: target, outgoing: transition.slide || transition.fade || transition.flip ? page : 0, ...transition });
  } else if (presentation.outgoing && !outgoing) {
    present({ ...presentation, outgoing: 0, slide: false, fade: false, flip: false });
  }

  const forget = useCallback((number: number) => {
    setPrepared((previous) => {
      if (!previous[number]) return previous;
      const next = { ...previous };
      delete next[number];
      return next;
    });
  }, []);
  const prepare = useCallback((number: number, aspectRatio: number) => {
    setPrepared((previous) => previous[number] === aspectRatio ? previous : { ...previous, [number]: aspectRatio });
  }, []);
  const clearOutgoing = useCallback((id: number) => {
    present((current) => current.id === id && current.outgoing
      ? { ...current, outgoing: 0, fade: false, slide: false, flip: false } : current);
  }, []);

  useLayoutEffect(() => {
    if (pageReady === -1) onError();
  }, [onError, pageReady]);

  useLayoutEffect(() => {
    if (!page || notified.current === id) return;
    notified.current = id;
    zoomOwner.set(0);
    scrollEnabled.set(true);
    onPage(page, count);
  }, [count, id, onPage, page, scrollEnabled, zoomOwner]);

  useLayoutEffect(() => {
    if (!outgoing) {
      progress.set(1);
      return;
    }
    progress.set(0);
    animationId.set(id);
    progress.set(withTiming(1, animateFlip ? flipTiming : timing, (done) => {
      if (done) scheduleOnRN(clearOutgoing, id);
    }));
    return () => cancelAnimation(progress);
  }, [animateFlip, animationId, clearOutgoing, id, outgoing, progress]);

  const swipe = (physical: ChapterDirection) => onStep(manga ? (physical === 1 ? -1 : 1) : physical);

  return (
    <View style={s.viewport} onLayout={({ nativeEvent: { layout: { width, height } } }) => {
      setViewport((current) => current.width === width && current.height === height ? current : { width, height });
    }}>
      {viewport.width > 0 && viewport.height > 0 && slots.map((number) => {
        const active = number === page;
        const phase = active ? 'current' : number === outgoing ? 'outgoing' : 'hidden';
        const resolution = active && zoom.id === id ? zoom.scale : 1;
        return (
          <PageLayer key={number} phase={phase} page={number} progress={progress} animationId={animationId} id={id} forget={forget} prepare={prepare}
            width={viewport.width} direction={direction * (manga ? -1 : 1)} slide={animateSlide} fade={animateFade} flip={animateFlip}>
            {(onReady, onError) => (
              <ZoomableComicPage number={number} {...viewport} vertical={false} zoomed={resolution > 1}
                aspectRatio={prepared[number] > 0 ? prepared[number] : 1} zoomOwner={zoomOwner} scrollEnabled={scrollEnabled}
                onTap={onTap} onSwipe={swipe} onZoomSettled={(scale) => setZoom((current) => current.id > id ? current : { id, scale })}>
                {renderPage({ page: number, ...viewport, resolution, onReady, onError })}
              </ZoomableComicPage>
            )}
          </PageLayer>
        );
      })}
      {!!page && target !== page && (
        <PendingPage key={target} page={target} uri={preview?.(target)} background={colors.raised} />
      )}
    </View>
  );
}

/**
 * While the next page gets ready: its own file blurred in place when it is already on the device,
 * and the lilac ring only if the wait lasts. Nothing jumps when the page arrives.
 */
function PendingPage({ page, uri, background }: { page: number; uri?: string; background: string }) {
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" accessible accessibilityLabel={`Preparando página ${page}`} style={s.pendingLayer}>
      {uri && <Animated.View entering={FadeIn.duration(160).delay(120)} style={StyleSheet.absoluteFill}>
        <Image accessible={false} source={{ uri }} resizeMode="contain" resizeMethod="resize" resizeMultiplier={0.12} blurRadius={12}
          fadeDuration={0} style={StyleSheet.absoluteFill} />
      </Animated.View>}
      <Animated.View entering={FadeIn.duration(180).delay(250)} style={[s.pending, { backgroundColor: background }]}>
        <PageRing />
      </Animated.View>
    </View>
  );
}

function PageLayer({ children, phase, page, progress, animationId, id, width, direction, slide, fade, flip, forget, prepare }: {
  children: (onReady: PageContent['onReady'], onError: PageContent['onError']) => ReactNode;
  phase: 'hidden' | 'outgoing' | 'current'; page: number; progress: SharedValue<number>;
  animationId: SharedValue<number>; id: number;
  width: number; direction: number; slide: boolean; fade: boolean; flip: boolean; forget: (page: number) => void;
  prepare: (page: number, aspectRatio: number) => void;
}) {
  const [aspectRatio, setAspectRatio] = useState(0);
  useLayoutEffect(() => () => forget(page), [forget, page]);
  useLayoutEffect(() => {
    if (aspectRatio) prepare(page, aspectRatio);
  }, [aspectRatio, page, prepare]);
  const current = phase === 'current';
  const turning = flip && phase === 'outgoing';
  const animated = useAnimatedStyle(() => {
    const fraction = animationId.value === id ? progress.value : 0;
    // The leaf turns on its spine edge: the left one going forward, the right one going back.
    const spine = direction > 0 ? -width / 2 : width / 2;
    return {
      opacity: phase === 'hidden' ? 0 : current && fade ? fraction : 1,
      transform: turning
        ? [{ perspective: width * 2.6 }, { translateX: spine }, { rotateY: `${-direction * 90 * fraction}deg` }, { translateX: -spine }]
        : [{ translateX: slide ? direction * width * (current ? 1 - fraction : -fraction) : 0 }],
    };
  });
  const shade = useAnimatedStyle(() => ({ opacity: turning && animationId.value === id ? progress.value * 0.55 : 0 }));
  return (
    <Animated.View pointerEvents={current ? 'auto' : 'none'} accessibilityElementsHidden={!current}
      importantForAccessibility={current ? 'auto' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, { zIndex: turning ? 3 : current ? 2 : phase === 'outgoing' ? 1 : 0 }, animated]}>
      {children(setAspectRatio, () => setAspectRatio(-1))}
      {turning && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.leafShade, shade]} />}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden' },
  pendingLayer: { ...StyleSheet.absoluteFill, zIndex: 4, alignItems: 'center', justifyContent: 'center' },
  pending: { borderRadius: 28, padding: 10 },
  leafShade: { backgroundColor: '#000' },
});
