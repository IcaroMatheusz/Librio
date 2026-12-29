import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useLibraryTheme } from '../design/libraryTheme';
import { PageThumb, type LoadPage } from './PageThumb';
import { pageAtFraction, pageFraction } from '../lib/pageNavigation';

const inset = 8;

export function ReadingProgress({ page, total, screen, requested, reversed = false, load, marks, onScrub, onSelect }: {
  page: number; total: number; screen?: boolean; requested?: number | null; reversed?: boolean; load?: LoadPage;
  /** Chapter starts, as fractions of the bar, drawn as small marks. */
  marks?: readonly number[];
  /** A finger is resting on the bar, or left it. */
  onScrub?: (active: boolean) => void; onSelect: (page: number) => void;
}) {
  const { colors } = useLibraryTheme();
  const [preview, setPreview] = useState<number | null>(null);
  const width = useSharedValue(0);
  const initialPosition = pageFraction(requested ?? page, total);
  const position = useSharedValue(initialPosition);
  const startingPosition = useSharedValue(initialPosition);
  /** Where the finger is. The bar itself only follows it once the drag begins. */
  const pointer = useSharedValue(initialPosition);
  const touching = useSharedValue(false);
  const dragging = useSharedValue(false);
  const lastPreview = useSharedValue(0);
  const disabled = total <= 1;
  const label = screen ? 'Tela' : 'Página';

  useEffect(() => {
    if (!dragging.value) position.set(pageFraction(requested ?? page, total));
  }, [dragging, page, position, requested, total]);

  function ratioAt(x: number) {
    'worklet';
    const along = Math.max(0, Math.min(1, (x - inset) / Math.max(1, width.value)));
    return reversed ? 1 - along : along;
  }

  function follow(ratio: number) {
    'worklet';
    pointer.set(ratio);
    const next = 1 + Math.round(ratio * (total - 1));
    if (touching.value && next !== lastPreview.value) {
      lastPreview.set(next);
      scheduleOnRN(setPreview, next);
    }
    return next;
  }

  function move(x: number) {
    'worklet';
    const ratio = ratioAt(x);
    position.set(ratio);
    return follow(ratio);
  }

  function hold(active: boolean) {
    if (!active) setPreview(null);
    onScrub?.(active);
  }

  function select(next: number) {
    setPreview(null);
    if (next !== (requested ?? page)) onSelect(next);
  }

  const drag = usePanGesture({
    enabled: !disabled,
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    // The preview shows as soon as the finger lands, before anything moves.
    onBegin: ({ x }) => {
      lastPreview.set(0);
      touching.set(true);
      scheduleOnRN(hold, true);
      follow(ratioAt(x));
    },
    onFinalize: () => {
      if (!touching.value) return;
      touching.set(false);
      scheduleOnRN(hold, false);
    },
    onActivate: ({ x }) => {
      startingPosition.set(position.value);
      dragging.set(true);
      move(x);
    },
    onUpdate: ({ x }) => { move(x); },
    onDeactivate: ({ canceled, x }) => {
      if (!dragging.value) return;
      dragging.set(false);
      if (canceled) {
        position.set(startingPosition.value);
        scheduleOnRN(setPreview, null);
      } else {
        const next = move(x);
        position.set((next - 1) / (total - 1));
        scheduleOnRN(select, next);
      }
    },
  });
  const tap = useTapGesture({
    enabled: !disabled,
    // Holding to look at the page and letting go still opens it.
    maxDuration: 60_000,
    onDeactivate: ({ canceled, x }) => {
      if (!canceled) {
        const next = move(x);
        position.set((next - 1) / (total - 1));
        scheduleOnRN(select, next);
      }
    },
  });
  const gesture = useExclusiveGestures(drag, tap);
  const fill = useAnimatedStyle(() => ({ width: `${position.value * 100}%` }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: (reversed ? 1 - position.value : position.value) * width.value }] }));
  const bubbleWidth = load ? 104 : 76;
  const bubble = useAnimatedStyle(() => {
    const center = inset + (reversed ? 1 - pointer.value : pointer.value) * width.value;
    return { transform: [{ translateX: Math.max(0, Math.min(width.value + inset * 2 - bubbleWidth, center - bubbleWidth / 2)) }] };
  });

  return (
    <GestureDetector gesture={gesture} touchAction="pan-y">
      <View accessible accessibilityRole="adjustable" accessibilityLabel={`Navegar por ${screen ? 'telas' : 'páginas'}`}
        accessibilityState={{ disabled }} accessibilityValue={{ min: 1, max: total, now: preview ?? page, text: `${label} ${preview ?? page} de ${total}` }}
        accessibilityActions={disabled ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName !== 'increment' && actionName !== 'decrement') return;
          const delta = actionName === 'increment' ? 1 : -1;
          select(pageAtFraction(((requested ?? page) - 1 + delta) / Math.max(total - 1, 1), total));
        }}
        style={s.touch}>
        <View pointerEvents="none" style={[s.track, { backgroundColor: colors.track }]}
          onLayout={({ nativeEvent }) => { width.set(nativeEvent.layout.width); }}>
          <Animated.View style={[s.fill, { backgroundColor: colors.progress }, reversed && s.fromRight, fill]} />
          {marks?.map((mark) => <View key={mark} style={[s.mark, { left: `${(reversed ? 1 - mark : mark) * 100}%`, backgroundColor: colors.text }]} />)}
          {!disabled && <Animated.View style={[s.thumb, { backgroundColor: colors.progress, borderColor: colors.surface }, thumb]} />}
        </View>
        {preview !== null && <Animated.View pointerEvents="none"
          style={[s.preview, { width: bubbleWidth, backgroundColor: colors.raised, borderColor: colors.controlBorder }, bubble]}>
          {load && <PageThumb page={preview} width={90} load={load} />}
          <Text style={[s.previewLabel, { color: colors.text }]}>{label} {preview}</Text>
        </Animated.View>}
      </View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  touch: { minHeight: 44, justifyContent: 'flex-end', paddingHorizontal: inset, paddingBottom: 17 },
  track: { height: 6, borderRadius: 3 },
  fill: { height: 6, borderRadius: 3 },
  thumb: { position: 'absolute', top: -8, left: -11, width: 22, height: 22, borderRadius: 11, borderWidth: 3 },
  fromRight: { alignSelf: 'flex-end' },
  mark: { position: 'absolute', top: -3, width: 2, height: 12, marginLeft: -1, borderRadius: 1, opacity: 0.55 },
  preview: { position: 'absolute', left: 0, bottom: 46, alignItems: 'center', gap: 4, padding: 6, borderRadius: 12, borderWidth: 1 },
  previewLabel: { fontSize: 13, lineHeight: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
