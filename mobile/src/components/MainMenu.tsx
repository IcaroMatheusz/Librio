import { useEffect, useState, type PropsWithChildren } from 'react';
import { Lucide } from '@react-native-vector-icons/lucide';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useLibraryTheme, type LibraryIcon } from '../design/libraryTheme';
import { MenuInset, menuRailWidth, useResponsiveLayout, usesMenuRail } from './atoms';

type Section = 'shelf' | 'volumes' | 'statistics' | 'profile';

/** Wraps a main screen: a bar below it on phones, a rail beside it on wide or very short windows.
 *  The shelf stays at the base of the stack, so the system back button always returns to it. */
export function MainMenu({ current, guest = false, children }: PropsWithChildren<{ current: Section; guest?: boolean }>) {
  const { colors } = useLibraryTheme();
  const { width, height } = useResponsiveLayout();
  const rail = usesMenuRail(width, height);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  const offline = guest ? '1' : undefined;
  const items: { section: Section; label: string; icon: LibraryIcon }[] = [
    { section: 'shelf', label: 'Estante', icon: 'library-big' },
    { section: 'volumes', label: 'Volumes', icon: 'layers' },
    { section: 'statistics', label: 'Estatísticas', icon: 'chart-no-axes-column' },
    guest ? { section: 'profile', label: 'Entrar', icon: 'log-in' } : { section: 'profile', label: 'Perfil', icon: 'user-round' },
  ];

  function open(section: Section) {
    if (section === current) return;
    if (section === 'shelf') { router.dismissTo({ pathname: '/library', params: { offline } }); return; }
    if (section === 'profile' && guest) { router.replace('/'); return; }
    const go = current === 'shelf' ? router.navigate : router.replace;
    if (section === 'volumes') go({ pathname: '/details', params: { kind: 'volumes', offline } });
    else if (section === 'statistics') go({ pathname: '/statistics', params: { offline } });
    else go('/profile');
  }

  const menu = <View accessibilityRole="tablist" accessibilityLabel="Menu principal"
    style={[rail ? s.rail : s.bar, { backgroundColor: colors.background, borderColor: colors.border }]}>
    {items.map(({ section, label, icon }) => {
      const selected = section === current;
      const color = selected ? colors.accent : colors.secondary;
      return <Pressable key={section} accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected}
        accessibilityState={{ selected }} onPress={() => open(section)} android_ripple={{ color: colors.border }}
        style={({ pressed }) => [s.item, rail && s.railItem, pressed && s.pressed]}>
        <View style={[s.mark, selected && { backgroundColor: colors.accentSoft }]}>
          <Lucide name={icon} size={21} color={color} accessible={false} />
        </View>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[s.label, { color }]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
  // The side rail never competes with the keyboard for height.
  return <MenuInset.Provider value={rail ? menuRailWidth : 0}>
    <View style={[s.frame, rail && s.frameRail]}>
      <View style={s.screen}>{children}</View>
      {(rail || !typing) && menu}
    </View>
  </MenuInset.Provider>;
}

const s = StyleSheet.create({
  frame: { flex: 1 }, frameRail: { flexDirection: 'row-reverse' }, screen: { flex: 1, minWidth: 0 },
  rail: { width: menuRailWidth, justifyContent: 'center', gap: 8, borderRightWidth: StyleSheet.hairlineWidth },
  railItem: { flex: 0, maxWidth: undefined },
  bar: { flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 6, paddingVertical: 5, borderTopWidth: StyleSheet.hairlineWidth },
  item: { flex: 1, maxWidth: 180, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 16, overflow: 'hidden' },
  mark: { width: 58, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  pressed: { opacity: 0.78 },
});
