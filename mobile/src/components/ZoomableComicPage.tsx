import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector, useCompetingGestures, useExclusiveGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture,
  type NativeGesture,
} from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const maximumScale = 4;
const zoomThreshold = 1.03;

type Props = {
  children: ReactNode; aspectRatio: number; number: number; width: number; height: number; vertical: boolean; zoomed: boolean;
  zoomOwner: SharedValue<number>; scrollEnabled: SharedValue<boolean>; scrollGesture?: NativeGesture;
  onTap: (x: number, width: number, y?: number, height?: number) => void; onZoomChange?: (zoomed: boolean) => void;
  onSwipe?: (direction: -1 | 1) => void; onZoomSettled?: (scale: number) => void;
};

export function ZoomableComicPage({ children, aspectRatio, number, width, height, vertical, zoomed, zoomOwner, scrollGesture,
  scrollEnabled, onTap, onZoomChange, onSwipe, onZoomSettled }: Props) {
  const centerX = width / 2;
  const centerY = height / 2;
  const fitWidth = Math.min(width, height * aspectRatio);
  const fitHeight = Math.min(height, width / aspectRatio);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const panEnabled = useSharedValue(false);
  const pinching = useSharedValue(false);
  const baseline = useSharedValue({ scale: 1, x: 0, y: 0 });
  const origin = useSharedValue({ x: 0, y: 0 });

  function limit(value: number, scaled: number, frame: number) {
    'worklet';
    const bound = Math.max(0, (scaled - frame) / 2);
    return Math.max(-bound, Math.min(bound, value));
  }

  function update(nextScale: number, nextX: number, nextY: number, animate = false) {
    'worklet';
    const constrainedX = limit(nextX, nextScale * fitWidth, width);
    const constrainedY = limit(nextY, nextScale * fitHeight, height);
    scale.set(animate ? withTiming(nextScale, { duration: 170 }) : nextScale);
    x.set(animate ? withTiming(constrainedX, { duration: 170 }) : constrainedX);
    y.set(animate ? withTiming(constrainedY, { duration: 170 }) : constrainedY);
  }

  function lock(locked: boolean, resolution = 1) {
    'worklet';
    zoomOwner.set(locked ? number : 0);
    scrollEnabled.set(!locked);
    panEnabled.set(locked);
    if (onZoomChange) scheduleOnRN(onZoomChange, locked);
    if (onZoomSettled) scheduleOnRN(onZoomSettled, resolution);
  }

  useAnimatedReaction(() => zoomOwner.value, (owner, previous) => {
    if (previous === number && owner !== number) {
      panEnabled.set(false);
      update(1, 0, 0);
    }
  });
  useAnimatedReaction(() => [fitWidth, fitHeight], () => {
    update(scale.value, x.value, y.value);
  }, [fitWidth, fitHeight, width, height]);

  const pinch = usePinchGesture({
    simultaneousWith: scrollGesture,
    onBegin: () => { if (zoomOwner.value === 0 || zoomOwner.value === number) scrollEnabled.set(false); },
    onActivate: (event) => {
      if (zoomOwner.value && zoomOwner.value !== number) return;
      pinching.set(true);
      cancelAnimation(scale);
      cancelAnimation(x);
      cancelAnimation(y);
      baseline.set({ scale: scale.value, x: x.value, y: y.value });
      origin.set({ x: event.focalX - centerX, y: event.focalY - centerY });
    },
    onUpdate: (event) => {
      if (!pinching.value) return;
      const start = baseline.value;
      const next = Math.max(1, Math.min(maximumScale, start.scale * event.scale));
      const ratio = next / start.scale;
      update(next, event.focalX - centerX - (origin.value.x - start.x) * ratio,
        event.focalY - centerY - (origin.value.y - start.y) * ratio);
    },
    onFinalize: () => {
      if (!pinching.value) {
        scrollEnabled.set(zoomOwner.value === 0);
        return;
      }
      pinching.set(false);
      const enlarged = scale.value > zoomThreshold;
      if (!enlarged) update(1, 0, 0, true);
      lock(enlarged, enlarged ? scale.value : 1);
    },
  });

  const pan = usePanGesture({
    enabled: panEnabled,
    maxPointers: 1,
    minDistance: 5,
    onUpdate: ({ changeX, changeY }) => {
      if (!pinching.value) update(scale.value, x.value + changeX, y.value + changeY);
    },
  });
  const swipeEnabled = useDerivedValue(() => Boolean(onSwipe) && zoomOwner.value === 0);
  const swipe = usePanGesture({
    enabled: swipeEnabled,
    maxPointers: 1,
    activeOffsetX: [-16, 16],
    failOffsetY: [-22, 22],
    onDeactivate: ({ canceled, translationX, velocityX }) => {
      if (!canceled && !pinching.value && onSwipe && (Math.abs(translationX) >= Math.min(width * 0.16, 100)
        || (Math.abs(translationX) >= 20 && Math.abs(velocityX) >= 450))) {
        scheduleOnRN(onSwipe, translationX < 0 ? 1 : -1);
      }
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2, maxDelay: 230, maxDistance: 14,
    onDeactivate: (event) => {
      if (event.canceled || (zoomOwner.value && zoomOwner.value !== number)) return;
      if (zoomOwner.value === number) {
        update(1, 0, 0, true);
        lock(false);
      } else {
        const next = 2.5;
        update(next, (centerX - event.x) * (next - 1), (centerY - event.y) * (next - 1), true);
        lock(true, next);
      }
    },
  });
  const singleTap = useTapGesture({
    maxDistance: 12,
    onDeactivate: (event) => {
      if (!event.canceled) scheduleOnRN(onTap, zoomOwner.value ? centerX : event.x, width, zoomOwner.value ? centerY : event.y, height);
    },
  });
  const taps = useExclusiveGestures(doubleTap, singleTap);
  const zoomOrTap = useCompetingGestures(pinch, taps);
  const gesture = useSimultaneousGestures(zoomOrTap, pan, swipe);
  const animated = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture} touchAction={zoomed ? 'none' : vertical ? 'pan-y' : 'pan-x'}>
      <View accessible accessibilityRole="button" accessibilityLabel={`Página ${number}. Mostrar controles`}
        accessibilityHint="Use pinça ou dois toques para ajustar o zoom"
        accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => onTap(centerX, width, centerY, height)}
        style={[s.page, { width, height }]}>
        <Animated.View style={[StyleSheet.absoluteFill, animated]}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  page: { alignSelf: 'center', overflow: 'hidden' },
});
