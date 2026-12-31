import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { libraryType, useLibraryTheme } from '../design/libraryTheme';
import { bookArtFolder, keepBookArt, readBookArt, type BookArt } from '../lib/bookArt';
import type { LocalBook } from '../lib/types';

const message = (failure: unknown) => failure instanceof Error ? failure.message : 'Tente de novo.';

/** Pages and illustrations of the work itself. The file is only opened when the reader asks. */
export function BookArtPicker({ book, onPick }: { book: LocalBook; onPick: (uri: string) => void }) {
  const { colors } = useLibraryTheme();
  const [source] = useState(book);
  const [art, setArt] = useState<BookArt[]>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const folder = bookArtFolder();
    const reading = readBookArt(source, folder, controller.signal).then(
      (found) => { if (!controller.signal.aborted) setArt(found); },
      (failure) => { if (!controller.signal.aborted) setError(message(failure)); },
    );
    return () => {
      controller.abort();
      void reading.finally(() => { if (folder.exists) folder.delete(); });
    };
  }, [source]);

  async function pick(uri: string) {
    if (saving) return;
    setSaving(true);
    setError('');
    try { onPick(await keepBookArt(uri)); }
    catch (failure) { setError(message(failure)); }
    finally { setSaving(false); }
  }

  const note = [libraryType.body, { color: colors.secondary }];
  return <View accessibilityLabel="Arte da obra" style={s.stack}>
    {!!error && <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.danger }]}>{error}</Text>}
    {!art && !error && <Text accessibilityLiveRegion="polite" style={note}>Abrindo a obra…</Text>}
    {art && <Text style={note}>{art.length ? 'Toque em uma imagem. Depois dá para ajustar o enquadramento.' : 'Esta obra não tem ilustrações que sirvam de banner. Escolha uma imagem sua.'}</Text>}
    {art?.map(({ uri, label }) => <Pressable key={uri} accessibilityRole="button" accessibilityLabel={`Usar como banner: ${label}`}
      accessibilityState={{ disabled: saving }} disabled={saving} onPress={() => void pick(uri)} style={({ pressed }) => [s.item, pressed && s.pressed]}>
      <Image source={{ uri }} resizeMode="cover" resizeMethod="resize" style={[s.image, { backgroundColor: colors.inset }]} />
      <Text style={[libraryType.caption, { color: colors.muted }]}>{label}</Text>
    </Pressable>)}
  </View>;
}

const s = StyleSheet.create({
  stack: { gap: 12 }, item: { gap: 4 }, pressed: { opacity: 0.75 },
  image: { width: '100%', aspectRatio: 17 / 6, borderRadius: 14 },
});
