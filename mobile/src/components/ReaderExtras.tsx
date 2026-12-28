import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Lucide } from '@react-native-vector-icons/lucide';
import { LibraryButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { tapZones, type TapLayout } from '../lib/tapZones';
import { PageThumb, type LoadPage } from './PageThumb';

const zoneNames = { '-1': 'Voltar', '1': 'Avançar', menu: 'Menu' } as const;
const zoneColors = { '-1': 'rgba(166,133,255,0.35)', '1': 'rgba(112,8,231,0.45)', menu: 'rgba(254,230,133,0.2)' } as const;

/** Where each tap goes, drawn over the page for a moment. It never takes the touch. */
export function TapZonesOverlay({ layout, inverted, rtl }: { layout: TapLayout; inverted: boolean; rtl: boolean }) {
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(200)} pointerEvents="none"
      importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { zIndex: 1 }]}>
      {tapZones(layout, inverted, rtl).map((zone, index) => {
        const key = String(zone.action) as keyof typeof zoneNames;
        return <View key={index} style={[s.zone, { left: `${zone.x * 100}%`, top: `${zone.y * 100}%`, width: `${zone.width * 100}%`,
          height: `${zone.height * 100}%`, backgroundColor: zoneColors[key] }]}>
          <Text style={s.zoneText}>{zoneNames[key]}</Text>
        </View>;
      })}
    </Animated.View>
  );
}

/** After a jump by the bar, the grid or the number, keeps the place the reading came from. */
export function ReturnSpot({ label, page, load, bottom, onReturn, onDismiss }: {
  label: string; page: number; load?: LoadPage; bottom: number; onReturn: () => void; onDismiss: () => void;
}) {
  const { colors } = useLibraryTheme();
  return (
    <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)}
      style={[s.spot, { bottom: bottom + 12, backgroundColor: colors.raised, borderColor: colors.accent }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onReturn}
        style={({ pressed }) => [s.spotMain, pressed && { opacity: 0.75 }]}>
        {load ? <PageThumb page={page} width={32} load={load} /> : <Lucide name="undo-2" size={18} color={colors.accent} accessible={false} />}
        <Text style={[libraryType.label, { color: colors.text }]}>{label}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Esquecer o lugar anterior" hitSlop={8} onPress={onDismiss}
        style={[s.spotClose, { borderLeftColor: colors.border }]}>
        <Lucide name="x" size={16} color={colors.secondary} accessible={false} />
      </Pressable>
    </Animated.View>
  );
}

/** Between two chapters: names where the reading goes before it goes there. */
export function ChapterEnd({ index, count, bottom, onNext, onStay }: {
  index: number; count: number; bottom: number; onNext: () => void; onStay: () => void;
}) {
  const { colors } = useLibraryTheme();
  const known = count > 1 && index >= 0;
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, s.endLayer]}>
      <Pressable accessibilityLabel="Ficar nesta página" style={StyleSheet.absoluteFill} onPress={onStay} />
      <View style={[s.endCard, { marginBottom: bottom, backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[libraryType.label, { color: colors.secondary }]}>{known ? `Fim do capítulo ${index + 1} de ${count}` : 'Fim do capítulo'}</Text>
        <Text accessibilityRole="header" style={[s.endTitle, { color: colors.text }]}>{known ? `Próximo: capítulo ${index + 2}` : 'Próximo capítulo'}</Text>
        <LibraryButton label="Continuar lendo" icon="arrow-right" onPress={onNext} />
        <LibraryButton label="Ficar nesta página" variant="quiet" onPress={onStay} />
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  zone: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.25)' },
  zoneText: { color: '#fff', fontSize: 15, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 4 },
  spot: { position: 'absolute', right: 12, zIndex: 3, flexDirection: 'row', alignItems: 'stretch', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  spotMain: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 12, minHeight: 44 },
  spotClose: { justifyContent: 'center', paddingHorizontal: 10, borderLeftWidth: StyleSheet.hairlineWidth },
  endLayer: { zIndex: 4, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: 16 },
  endCard: { width: '100%', maxWidth: 420, gap: 10, padding: 20, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'stretch' },
  endTitle: { fontSize: 20, lineHeight: 26, fontWeight: '800' },
});
