import { useEffect, type PropsWithChildren } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useLibraryTheme } from '../design/libraryTheme';
import { Wizard } from './Wizard';

export function LoadingIndicator({ label }: { label: string }) {
  const { colors } = useLibraryTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" style={s.status}>
      <ActivityIndicator color={colors.accent} />
      <Text style={[s.label, { color: colors.secondary }]}>{label}</Text>
    </View>
  );
}

/** A 0 → 1 loop that stands still when the device asks for less motion. */
function useLoop(duration: number, reduced: boolean, easing = Easing.linear) {
  const progress = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    progress.set(withRepeat(withTiming(1, { duration, easing }), -1, false));
    return () => cancelAnimation(progress);
  }, [duration, easing, progress, reduced]);
  return progress;
}

/** The lilac ring of a page that is taking a moment. */
export function PageRing({ size = 34 }: { size?: number }) {
  const { colors } = useLibraryTheme();
  const reduced = useReducedMotion();
  const turn = useLoop(900, reduced);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  return <Animated.View accessible={false} style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 3,
    borderColor: colors.accentSoft, borderTopColor: colors.accent, boxShadow: `0 0 16px ${colors.accent}59` }, spin]} />;
}

/** Opening a work: the wizard reads while the file opens, over a thin moving bar. */
export function OpeningIndicator({ label, title }: { label: string; title?: string }) {
  const { colors } = useLibraryTheme();
  const reduced = useReducedMotion();
  const sweep = useLoop(1400, reduced, Easing.inOut(Easing.cubic));
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: -96 + sweep.value * 192 }] }));
  return (
    <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} accessibilityRole="progressbar" accessibilityLabel={title ? `${title}. ${label}` : label}
      accessibilityLiveRegion="polite" style={s.opening}>
      <Wizard mood="reading" size={128} />
      {!!title && <Text numberOfLines={2} style={[s.openingTitle, { color: colors.text }]}>{title}</Text>}
      <Text style={[s.label, s.center, { color: colors.secondary }]}>{label}</Text>
      <View style={[s.track, { backgroundColor: colors.track }]}>
        <Animated.View style={[s.bar, { backgroundColor: colors.accent }, reduced ? s.barStill : bar]} />
      </View>
    </Animated.View>
  );
}

export function Skeleton({ children }: PropsWithChildren) {
  const reduced = useReducedMotion();
  return <Animated.View accessible={false} entering={reduced ? undefined : FadeIn.duration(150)} style={s.skeleton}>{children}</Animated.View>;
}

/** A gray block that pulses slowly in the place of what is still on its way. */
export function SkeletonBlock({ width = '100%', height, radius = 8, aspectRatio, delay = 0 }: {
  width?: ViewStyle['width']; height?: number; radius?: number; aspectRatio?: number; delay?: number;
}) {
  const { colors } = useLibraryTheme();
  const reduced = useReducedMotion();
  const pulse = useLoop(1600, reduced, Easing.inOut(Easing.sin));
  const shown = useAnimatedStyle(() => {
    // Each block keeps its own phase, so a grid breathes like a wave.
    const phase = (pulse.value + delay / 1600) % 1;
    return { opacity: reduced ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(phase * Math.PI)) };
  });
  return <Animated.View style={[{ width, height, aspectRatio, borderRadius: radius, backgroundColor: colors.inset }, shown]} />;
}

const s = StyleSheet.create({
  status: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9, minHeight: 32 },
  label: { fontSize: 13, flexShrink: 1 },
  center: { textAlign: 'center' },
  skeleton: { gap: 12 },
  opening: { alignItems: 'center', gap: 10, maxWidth: 320 },
  openingTitle: { fontSize: 17, lineHeight: 22, fontWeight: '800', textAlign: 'center' },
  track: { width: 192, height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 4 },
  bar: { width: 96, height: 4, borderRadius: 2 },
  barStill: { width: 192 },
});
