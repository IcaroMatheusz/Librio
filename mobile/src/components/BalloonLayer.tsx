import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { libraryType, useLibraryTheme } from '../design/libraryTheme';
import { useCorrections, type Balloon } from '../lib/balloons';
import type { balloonLooks } from '../lib/readerLook';
import type { ChapterDirection } from '../lib/chapterNavigation';
import { useFeedback } from './AppSheet';
import { BalloonEditor } from './BalloonEditor';
import { useBalloonFinder } from './BalloonFinder';
import type { LoadPage } from './PageThumb';

const MARGIN = 10;
const LAST = Number.MAX_SAFE_INTEGER;
let explained = false;

type Props = {
  page: number; total: number; manga: boolean; scale: number; work?: string; load: LoadPage | undefined;
  controls: boolean; bars: { top: number; bottom: number }; reducedMotion: boolean;
  /** Shades the rest of the page while a balloon is enlarged. */
  shade: boolean;
  /** A lilac glow on the outline, or a blurred band of the page around the balloon. */
  look?: keyof typeof balloonLooks;
  /** Panel by panel: the same guided reading, one panel at a time. */
  panels?: boolean;
  editing: boolean; onEdited: () => void;
  /** Says whether a page change is still on its way. */
  isTurning: () => boolean;
  onStep: (direction: ChapterDirection) => void; onControls: (visible: boolean) => void;
};

/** Guided reading: covers the page, and each tap enlarges the next balloon before the page turns. */
export function BalloonLayer({ page, total, manga, scale, work, load, controls, bars, reducedMotion, shade, look = 'glow', panels = false, editing, onEdited, isTurning, onStep, onControls }: Props) {
  const { colors } = useLibraryTheme();
  const notify = useFeedback();
  const { corrections, save } = useCorrections(work);
  const wanted = useMemo(() => [page, page + 1, page + 2, page - 1].filter((number) => number >= 1 && number <= total), [page, total]);
  const finder = useBalloonFinder({ load, wanted, rtl: manga, corrections, panels });
  const thing = panels ? 'quadro' : 'balão';
  const [view, setView] = useState({ width: 0, height: 0 });
  const [spot, setSpot] = useState<{ page: number; at: number }>();
  const [hint, setHint] = useState(!explained);

  const found = finder.of(page);
  const pending = !finder.failed && !found;
  const count = found?.balloons.length ?? 0;
  const spotAt = spot?.page === page ? spot.at : -1;
  const at = pending ? -1 : Math.min(spotAt, count - 1);
  const balloon = found?.balloons[at];

  useEffect(() => { if (editing && finder.failed) onEdited(); }, [editing, finder.failed, onEdited]);

  function turn(direction: ChapterDirection) {
    setSpot(direction === -1 && page > 1 ? { page: page - 1, at: LAST } : undefined);
    onStep(direction);
  }
  function guide(direction: ChapterDirection) {
    if (isTurning()) return;
    explained = true;
    setHint(false);
    if (direction === 1) {
      // A second tap during the search does not wait: it turns the page.
      if (pending ? spotAt < 0 : at + 1 < count) setSpot({ page, at: at + 1 });
      else turn(1);
    } else if (at >= 0) setSpot(at ? { page, at: at - 1 } : undefined);
    else turn(-1);
  }
  function tap(x: number, y: number) {
    if (!controls && y < view.height * 0.1) return onControls(true);
    if (controls) onControls(false);
    // Almost the whole screen goes on. The side the reader comes from goes back.
    guide((manga ? x > view.width * 0.75 : x < view.width * 0.25) ? -1 : 1);
  }
  function swipe(physical: ChapterDirection) {
    if (isTurning()) return;
    setSpot(undefined);
    onStep(manga ? (physical === 1 ? -1 : 1) : physical);
  }

  const taps = useTapGesture({
    maxDistance: 12,
    onDeactivate: (event) => { if (!event.canceled) scheduleOnRN(tap, event.x, event.y); },
  });
  const swipes = usePanGesture({
    maxPointers: 1, activeOffsetX: [-16, 16], failOffsetY: [-22, 22],
    onDeactivate: ({ canceled, translationX, velocityX }) => {
      if (!canceled && (Math.abs(translationX) >= 60 || (Math.abs(translationX) >= 20 && Math.abs(velocityX) >= 450))) {
        scheduleOnRN(swipe, translationX < 0 ? 1 : -1);
      }
    },
  });
  const gesture = useCompetingGestures(taps, swipes);

  const message = finder.failed ? `Não foi possível procurar os ${panels ? 'quadros' : 'balões'}`
    : pending && spotAt >= 0 ? `Procurando os ${panels ? 'quadros' : 'balões'}…`
      : hint ? `Toque para ver cada ${thing}. Toque no alto da tela para abrir os controles.` : undefined;

  return (
    <View style={s.layer} pointerEvents="box-none">
      {finder.host}
      <GestureDetector gesture={gesture} touchAction="none">
        <View style={StyleSheet.absoluteFill} accessible accessibilityRole="button"
          accessibilityLabel={`Página ${page} de ${total}${balloon ? `, ${thing} ${at + 1} de ${count}` : ''}`}
          accessibilityHint={`Toque duas vezes para ir ao próximo ${thing}`}
          accessibilityActions={[{ name: 'activate' }, { name: 'previous', label: panels ? 'Quadro anterior' : 'Balão anterior' }, { name: 'controls', label: 'Mostrar controles' }]}
          onAccessibilityAction={({ nativeEvent: { actionName } }) => {
            if (actionName === 'controls') onControls(true);
            else guide(actionName === 'previous' ? -1 : 1);
          }}
          onLayout={({ nativeEvent: { layout: { width, height } } }) => setView({ width, height })}>
          {balloon && view.width > 0 && <>
            {shade && <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(180)} style={s.shade} />}
            <GrownBalloon key={`${page}-${at}`} balloon={balloon} aspectRatio={found!.aspectRatio} view={view} scale={scale}
              look={panels ? undefined : look} accent={colors.accent}
              top={controls ? bars.top : 0} bottom={controls ? bars.bottom : 0} animated={!reducedMotion} />
          </>}
        </View>
      </GestureDetector>
      {!!message && (
        <View pointerEvents="none" accessibilityLiveRegion="polite"
          style={[s.message, { bottom: (controls ? bars.bottom : 0) + 20, backgroundColor: colors.raised }]}>
          <Text style={[libraryType.label, s.messageText, { color: colors.text }]}>{message}</Text>
        </View>
      )}
      {editing && !panels && !finder.failed && (
        <BalloonEditor page={page} manga={manga} boxes={found?.balloons.map(({ box }) => box)} corrected={corrections?.[page] !== undefined}
          kept={!!work} getPicture={finder.picture}
          onSave={(boxes) => {
            setSpot(undefined);
            void save(page, boxes).catch(() => notify('Correção não salva', 'Ela vale só até você fechar a obra. Libere espaço no aparelho e corrija de novo.'));
          }}
          onClose={onEdited} />
      )}
    </View>
  );
}

const inside = (value: number, half: number, from: number, to: number) => Math.min(to - half, Math.max(from + half, value));

/** Grows from its own place on the page without leaving the screen. */
function GrownBalloon({ balloon, aspectRatio, view, scale, top, bottom, animated, look, accent }: {
  balloon: Balloon; aspectRatio: number; view: { width: number; height: number }; scale: number; top: number; bottom: number; animated: boolean;
  look?: keyof typeof balloonLooks; accent: string;
}) {
  const pageWidth = Math.min(view.width, view.height * aspectRatio);
  const pageHeight = pageWidth / aspectRatio;
  const width = balloon.width * pageWidth;
  const height = balloon.height * pageHeight;
  const fromX = (view.width - pageWidth) / 2 + (balloon.x + balloon.width / 2) * pageWidth;
  const fromY = (view.height - pageHeight) / 2 + (balloon.y + balloon.height / 2) * pageHeight;
  const start = top + MARGIN;
  const end = view.height - bottom - MARGIN;
  const grow = Math.max(0.1, Math.min(scale, (view.width - 2 * MARGIN) / width, (end - start) / height));
  const toX = inside(fromX, width * grow / 2, MARGIN, view.width - MARGIN);
  const toY = inside(fromY, height * grow / 2, start, end);
  const progress = useSharedValue(animated ? 0 : 1);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded && animated) progress.set(withTiming(1, { duration: 230, easing: Easing.out(Easing.cubic) }));
  }, [animated, loaded, progress]);
  const style = useAnimatedStyle(() => {
    const rest = 1 - progress.value;
    return { transform: [{ translateX: (fromX - toX) * rest }, { translateY: (fromY - toY) * rest }, { scale: 1 + (1 / grow - 1) * rest }] };
  });
  const halo = look === 'blur' ? balloon.halo : undefined;
  // The band is measured in fractions of the page, like the balloon; here it becomes a share of the balloon itself.
  const band = halo && {
    left: `${(halo.x - balloon.x) / balloon.width * 100}%`, top: `${(halo.y - balloon.y) / balloon.height * 100}%`,
    width: `${halo.width / balloon.width * 100}%`, height: `${halo.height / balloon.height * 100}%`,
  } as const;
  // dropShadow follows the transparent cut-out, so the glow hugs the balloon's own outline.
  const glow = look === 'glow' ? [{ dropShadow: { offsetX: 0, offsetY: 0, standardDeviation: 2, color: accent } },
    { dropShadow: { offsetX: 0, offsetY: 0, standardDeviation: 12, color: accent + 'B3' } }] : undefined;
  return (
    <Animated.View style={[{ position: 'absolute', left: toX - width * grow / 2, top: toY - height * grow / 2,
      width: width * grow, height: height * grow }, style]}>
      {band && <Image accessible={false} source={{ uri: halo.picture }} resizeMode="stretch" fadeDuration={0} style={[s.band, band]} />}
      <Image accessible={false} source={{ uri: balloon.picture }} resizeMode="stretch" fadeDuration={0} onLoad={() => setLoaded(true)}
        style={[StyleSheet.absoluteFill, glow && { filter: glow }]} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, zIndex: 1, overflow: 'hidden' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)' },
  band: { position: 'absolute' },
  message: { position: 'absolute', alignSelf: 'center', maxWidth: 340, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9, marginHorizontal: 20 },
  messageText: { textAlign: 'center' },
});
