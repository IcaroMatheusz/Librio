import { Pressable, StyleSheet, Text, View } from 'react-native';
import { libraryType, useLibraryTheme } from '../design/libraryTheme';

export function SegmentControl<T extends string>({ label, value, options, onChange, stretch = false }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; stretch?: boolean;
}) {
  const { colors } = useLibraryTheme();
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={[s.track, { backgroundColor: colors.inset }]}>
    {options.map((option) => {
      const selected = option.value === value;
      return <Pressable key={option.value} accessibilityRole="tab" aria-selected={selected} accessibilityState={{ selected }}
        onPress={() => onChange(option.value)}
        style={({ pressed }) => [s.item, stretch && s.stretch, selected && { backgroundColor: colors.accentSoft }, pressed && { opacity: 0.75 }]}>
        <Text style={[libraryType.caption, { color: selected ? colors.accent : colors.secondary }]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

const s = StyleSheet.create({
  track: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', borderRadius: 9, padding: 3, gap: 2 },
  item: { minHeight: 40, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7 },
  stretch: { flexGrow: 1 },
});
