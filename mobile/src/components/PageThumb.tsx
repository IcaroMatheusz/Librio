import { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { AppSheet } from './AppSheet';
import { useLibraryTheme } from '../design/libraryTheme';
import type { ReaderPage } from '../lib/reader';

export type LoadPage = (page: number, signal: AbortSignal) => Promise<ReaderPage>;

/** Waits a moment before asking for the page, so a fast scroll or drag does not extract every one it crosses. */
export function PageThumb({ page, width, load }: { page: number; width: number; load: LoadPage }) {
  const { colors } = useLibraryTheme();
  const [image, setImage] = useState<{ page: number; source: ReaderPage }>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void load(page, controller.signal).then((source) => {
        if (!controller.signal.aborted) setImage({ page, source });
      }).catch(() => {});
    }, 90);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [load, page]);
  return <View style={[s.thumb, { width, height: Math.round(width * 1.5), backgroundColor: colors.inset }]}>
    {image?.page === page && <Image accessible={false} source={{ uri: image.source.uri }} resizeMode="contain" resizeMethod="resize"
      fadeDuration={0} style={StyleSheet.absoluteFill} />}
  </View>;
}

const gap = 10;

export function PageGrid({ page, total, visible, load, onPick, onClose }: {
  page: number; total: number; visible: boolean; load: LoadPage; onPick: (page: number) => void; onClose: () => void;
}) {
  const { colors } = useLibraryTheme();
  const window = useWindowDimensions();
  const available = Math.min(560, window.width) - 40;
  const columns = Math.max(3, Math.floor((available + gap) / (104 + gap)));
  const width = Math.floor((available - gap * (columns - 1)) / columns);
  const rowHeight = Math.round((width - 12) * 1.5) + 42 + gap;
  const pages = Array.from({ length: total }, (_, index) => index + 1);
  return <AppSheet title={`Páginas (${total})`} visible={visible} onClose={onClose} scroll={false}>
    <FlatList key={columns} data={pages} numColumns={columns} keyExtractor={String}
      style={{ maxHeight: window.height * 0.68 }} columnWrapperStyle={{ gap }}
      initialNumToRender={columns * 3} maxToRenderPerBatch={columns} windowSize={3}
      initialScrollIndex={Math.max(0, Math.floor((page - 1) / columns) - 1)}
      getItemLayout={(_, index) => ({ index, length: rowHeight, offset: rowHeight * index })}
      renderItem={({ item }) => {
        const current = item === page;
        return <Pressable accessibilityRole="button" accessibilityLabel={`Ir para a página ${item}${item < page ? ', já lida' : ''}`} accessibilityState={{ selected: current }}
          onPress={() => onPick(item)}
          style={({ pressed }) => [s.tile, { width, height: rowHeight - gap }, current && { backgroundColor: colors.accentSoft, borderColor: colors.accent }, pressed && s.pressed]}>
          <View style={item < page && s.read}><PageThumb page={item} width={width - 12} load={load} /></View>
          {item < page && <View style={[s.check, { backgroundColor: colors.accent }]}><Lucide name="check" size={12} color="#fff" accessible={false} /></View>}
          <Text style={[s.number, { color: current ? colors.accent : colors.secondary }]}>{item}</Text>
        </Pressable>;
      }} />
  </AppSheet>;
}

const s = StyleSheet.create({
  thumb: { borderRadius: 6, overflow: 'hidden' },
  tile: { alignItems: 'center', gap: 6, padding: 5, marginBottom: gap, borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  number: { fontSize: 13, lineHeight: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.75 },
  read: { opacity: 0.55 },
  check: { position: 'absolute', top: 10, right: 10, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
