import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useLibraryTheme } from '../design/libraryTheme';
import { pageAtFraction, pageFraction } from '../lib/pageNavigation';

const inset = 8;

export function ReadingProgress({ page, total, screen, requested, onSelect }: {
  page: number; total: number; screen?: boolean; requested?: number | null; onSelect: (page: number) => void;
}) {
  const { colors } = useLibraryTheme();
  const [preview, setPreview] = useState<number | null>(null);
  const width = useSharedValue(0);
  const initialPosition = pageFraction(requested ?? page, total);
  const position = useSharedValue(initialPosition);
  const startingPosition = useSharedValue(initialPosition);
  const dragging = useSharedValue(false);
  const lastPreview = useSharedValue(0);
  const disabled = total <= 1;
  const label = screen ? 'Tela' : 'Página';

  useEffect(() => {
    if (!dragging.value) position.set(pageFraction(requested ?? page, total));
  }, [dragging, page, position, requested, total]);

  function move(x: number) {
    'worklet';
    const ratio = Math.max(0, Math.min(1, (x - inset) / Math.max(1, width.value)));
    position.set(ratio);
    const next = 1 + Math.round(ratio * (total - 1));
    if (dragging.value && next !== lastPreview.value) {
      lastPreview.set(next);
      scheduleOnRN(setPreview, next);
    }
    return next;
  }

  function select(next: number) {
    setPreview(null);
    if (next !== (requested ?? page)) onSelect(next);
  }

  const drag = usePanGesture({
    enabled: !disabled,
    activeOffsetX: [-4, 4],
    failOffsetY: [-12, 12],
    onActivate: ({ x }) => {
      startingPosition.set(position.value);
      lastPreview.set(0);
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
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: position.value * width.value }] }));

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
          <Animated.View style={[s.fill, { backgroundColor: colors.accent }, fill]} />
          {!disabled && <Animated.View style={[s.thumb, { backgroundColor: colors.accent }, thumb]} />}
        </View>
        {preview !== null && <Text pointerEvents="none" style={[s.preview, { color: colors.text, backgroundColor: colors.raised }]}>
          {label} {preview} de {total}
        </Text>}
      </View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  touch: { minHeight: 44, justifyContent: 'flex-end', paddingHorizontal: inset, paddingBottom: 12 },
  track: { height: 3, borderRadius: 3 },
  fill: { height: 3, borderRadius: 3 },
  thumb: { position: 'absolute', top: -5, left: -6.5, width: 13, height: 13, borderRadius: 7 },
  preview: { position: 'absolute', top: 0, alignSelf: 'center', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
