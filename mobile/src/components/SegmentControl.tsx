import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { libraryType, useLibraryTheme, type LibraryIcon } from '../design/libraryTheme';

export function SegmentControl<T extends string>({ label, value, options, onChange, stretch = false }: {
  label: string; value: T; options: readonly { value: T; label: string; icon?: LibraryIcon }[]; onChange: (value: T) => void; stretch?: boolean;
}) {
  const { colors } = useLibraryTheme();
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={[s.track, { backgroundColor: colors.inset }]}>
    {options.map((option) => {
      const selected = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" aria-selected={selected} accessibilityState={{ selected }}
        onPress={() => onChange(option.value)}
        style={({ pressed }) => [s.item, stretch && s.stretch, selected && { backgroundColor: colors.accent }, pressed && { opacity: 0.75 }]}>
        {option.icon && <Lucide name={option.icon} size={17} color={selected ? colors.onAccent : colors.secondary} accessible={false} />}
        <Text style={[libraryType.caption, s.label, { color: selected ? colors.onAccent : colors.secondary }]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const s = StyleSheet.create({
  track: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', borderRadius: 14, padding: 3, gap: 2 },
  label: { fontSize: 13, fontWeight: '700' },
  item: { minHeight: 42, flexDirection: 'row', gap: 7, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 11 },
  stretch: { flexGrow: 1 },
});
