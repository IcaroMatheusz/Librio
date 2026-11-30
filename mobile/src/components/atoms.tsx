import type { PropsWithChildren } from 'react';
import { Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LibraryButton, libraryMetrics, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { responsiveLayout, type ShelfDensity } from '../lib/responsiveLayout';

export function useResponsiveLayout(density?: ShelfDensity) {
  const { width, height, fontScale } = useWindowDimensions();
  const safe = useSafeAreaInsets();
  return responsiveLayout(Math.max(0, width - safe.left - safe.right), Math.max(0, height - safe.top - safe.bottom), density, fontScale);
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
    paddingHorizontal: 6, paddingVertical: 3, fontSize: 10, fontWeight: '700' }}>{label}</Text>;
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
