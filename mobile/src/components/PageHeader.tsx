import type { ReactNode } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { libraryGradients, libraryInk, libraryType, useLibraryTheme, type LibraryIcon } from '../design/libraryTheme';
import { characters, type Character } from '../config/characters';
import { useResponsiveLayout } from './atoms';

/** Opens a secondary screen: optional toolbar, then the plain title. */
export function PageHeader({ title, caption, toolbar }: { title: string; caption?: string; toolbar?: ReactNode }) {
  const { colors } = useLibraryTheme();
  return <View style={[s.header, !toolbar && s.top]}>
    {toolbar}
    <View style={s.copy}>
      <Text accessibilityRole="header" style={[s.title, { color: colors.text }]}>{title}</Text>
      {!!caption && <Text accessibilityLiveRegion="polite" style={[libraryType.label, { color: colors.secondary }]}>{caption}</Text>}
    </View>
  </View>;
}

/** The card that opens a main tab: title on the left, character on the right. Dark in both themes. */
export function Masthead({ character, title, icon, caption, action }: {
  character: Character; title: string; icon: LibraryIcon; caption?: string; action?: ReactNode;
}) {
  const { isTablet } = useResponsiveLayout();
  const tall = useWindowDimensions().height >= 500;
  const { source, frame } = characters[character];
  return <View style={[s.banner, { minHeight: isTablet && tall ? 176 : 148 }]}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[s.figure, frame]}><Image accessible={false} source={source} resizeMode="contain" style={s.art} /></View>
      <View style={[StyleSheet.absoluteFill, { backgroundImage: libraryGradients.heroShade }]} />
    </View>
    <View style={s.bannerCopy}>
      <Text accessibilityRole="header" style={s.bannerTitle}>{title}<Text style={{ color: libraryInk.yellow }}>.</Text></Text>
      {!!caption && <View style={s.count}>
        <Lucide name={icon} size={15} color={libraryInk.yellow} accessible={false} />
        <Text accessibilityLiveRegion="polite" style={s.bannerCaption}>{caption}</Text>
      </View>}
      {action}
    </View>
  </View>;
}

const s = StyleSheet.create({
  header: { gap: 12 }, top: { paddingTop: 14 }, copy: { gap: 2 },
  title: { fontSize: 30, lineHeight: 34, letterSpacing: -1, fontWeight: '900' },
  banner: { overflow: 'hidden', borderRadius: 16, justifyContent: 'center', backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.hero },
  figure: { position: 'absolute' }, art: { width: '100%', height: '100%' },
  bannerCopy: { width: '65%', maxWidth: 430, alignItems: 'flex-start', paddingHorizontal: 18, paddingVertical: 17, gap: 10 },
  bannerTitle: { color: libraryInk.white, fontSize: 34, lineHeight: 37, fontWeight: '900', letterSpacing: -1.5 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerCaption: { flexShrink: 1, color: libraryInk.softOnHero, fontSize: 13, fontWeight: '600' },
});
