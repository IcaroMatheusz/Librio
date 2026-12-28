import { createContext, useContext, type PropsWithChildren } from 'react';
import { Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LibraryButton, libraryMetrics, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { responsiveLayout, type ShelfDensity } from '../lib/responsiveLayout';

/** Width taken by the side menu; screens below it lay out in what is left. */
export const MenuInset = createContext(0);
export const menuRailWidth = 92;
export const usesMenuRail = (width: number, height: number) => width >= 840 || (width >= 600 && height < 460);

export function useResponsiveLayout(density?: ShelfDensity, withMenu = false) {
  const inset = useContext(MenuInset);
  const { width, height, fontScale } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  const available = Math.max(0, width - safe.left - safe.right);
  const availableHeight = Math.max(0, height - safe.top - safe.bottom);
  const rail = withMenu && usesMenuRail(available, availableHeight) ? menuRailWidth : inset;
  return responsiveLayout(Math.max(0, available - rail), availableHeight, density, fontScale);
}

export function Screen({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const { colors } = useLibraryTheme();
  return <SafeAreaView style={[{ flex: 1, backgroundColor: colors.background }, style]}>{children}</SafeAreaView>;
}

export function BookIcon({ size = 20, color }: { size?: number; color?: string }) {
  const { colors } = useLibraryTheme();
  return <Lucide name="book-open" size={size} color={color ?? colors.accent} accessible={false} />;
}

export function Surface({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const { colors } = useLibraryTheme();
  return <View style={[{ padding: 16, borderRadius: libraryMetrics.radius.card, backgroundColor: colors.surface }, style]}>{children}</View>;
}

export function Badge({ label }: { label: string }) {
  const { colors } = useLibraryTheme();
  return <Text style={{ color: colors.secondary, backgroundColor: colors.inset, borderRadius: 4,
    paddingHorizontal: 6, paddingVertical: 3, fontSize: 12, fontWeight: '700' }}>{label}</Text>;
}

export function Action({ title, onPress, quiet, danger, disabled, style }: {
  title: string; onPress: () => void; quiet?: boolean; danger?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  return <LibraryButton label={title} onPress={onPress} disabled={disabled} style={style}
    variant={danger ? 'danger' : quiet ? 'secondary' : 'primary'} />;
}

export function Heading({ children, style }: PropsWithChildren<{ style?: TextStyle }>) {
  const { colors } = useLibraryTheme();
  return <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }, style]}>{children}</Text>;
}
