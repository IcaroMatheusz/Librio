import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { libraryGradients, libraryInk, libraryMetrics, LibraryIconButton, LibraryProgress, useLibraryTheme } from '../design/libraryTheme';
import { nativeMedia } from '../lib/nativeMedia';
import type { LibraryEntry } from '../lib/libraryEntries';

function Cover({ uri, title, small = false }: { uri?: string; title: string; small?: boolean }) {
  const [failed, setFailed] = useState<string>();
  if (uri && uri !== failed) return <Image accessible={false} source={{ uri }} resizeMode="cover" onError={() => setFailed(uri)} style={s.fillImage} />;
  return (
    <View style={[s.coverFallback, { backgroundImage: libraryGradients.cover, backgroundColor: libraryInk.hero }]}>
      <Lucide name="book-open" size={small ? 20 : 30} color={libraryInk.softOnHero} accessible={false} />
      {!small && <Text numberOfLines={3} style={[s.coverName, { color: libraryInk.white }]}>{title}</Text>}
    </View>
  );
}

type BookArt = Pick<LibraryEntry, 'title' | 'cover' | 'detail' | 'format' | 'offline' | 'book'>;

function availability(book: BookArt) {
  if (book.offline) return { icon: 'smartphone' as const, label: 'Disponível offline' };
  if (book.book) return { icon: 'cloud' as const, label: 'Requer conexão' };
  return { icon: 'circle-alert' as const, label: 'Arquivo indisponível' };
}

export function LibraryBookCard({ book, width, progress, read, edit, openLabel = 'Ler', selected, markOffline = false }: {
  book: BookArt; width: number; progress?: number; read: () => void; edit: () => void;
  openLabel?: string; selected?: boolean; markOffline?: boolean;
}) {
  const { colors } = useLibraryTheme();
  const status = availability(book);
  // Marking every cover says nothing: only what differs from the rest of the shelf gets a sign.
  const marked = selected !== undefined || (book.offline ? markOffline : !book.book && book.format !== 'Série');
  const format = book.format === 'Série' ? book.format : book.format.toUpperCase();
  return (
    <View style={{ width }}>
      <Pressable accessibilityRole={selected === undefined ? 'button' : 'checkbox'} aria-checked={selected}
        accessibilityState={selected === undefined ? undefined : { checked: selected }}
        accessibilityLabel={selected === undefined ? openLabel + ' ' + book.title : book.title}
        accessibilityHint={selected === undefined ? format + '. ' + status.label + '. Mantenha pressionado para ver opções' : undefined}
        onPress={read} onLongPress={selected === undefined ? () => { nativeMedia?.contextMenuHaptic?.(); edit(); } : undefined}
        style={({ pressed }) => [s.thumbnail, { backgroundColor: colors.inset }, pressed && s.pressed]}>
        <Cover uri={book.cover} title={book.title} />
        {marked && <View accessible={false} style={[s.availability, { backgroundColor: libraryInk.formatBackdrop }]}>
          <Lucide name={selected === undefined ? status.icon : selected ? 'square-check' : 'square'}
            size={selected === undefined ? 14 : 20} color={selected ? libraryInk.yellow : libraryInk.white} accessible={false} />
        </View>}
      </Pressable>
      <View style={s.caption}>
        <Pressable onPress={read} accessible={false} style={s.captionText}>
          <Text numberOfLines={2} style={[s.bookTitle, { color: colors.text }]}>{book.title}</Text>
          <Text numberOfLines={1} style={[s.detail, { color: colors.muted }]}>{[format, book.detail].filter(Boolean).join(' · ')}</Text>
        </Pressable>
        {selected === undefined && <LibraryIconButton icon="ellipsis" label={`Opções de ${book.title}`} onPress={edit} size={17} />}
      </View>
      {!!progress && <LibraryProgress value={progress} label={`Progresso de ${book.title}`} />}
    </View>
  );
}

export function ReadingCard({ book, percent, width, read, dismiss, context }: {
  book: BookArt; percent: number; width: number; read: () => void; dismiss: () => void; context?: string;
}) {
  const { colors, mode } = useLibraryTheme();
  const dark = mode === 'dark';
  return (
    <View style={[s.readingCard, { width, backgroundColor: colors.surface, backgroundImage: dark ? libraryGradients.feature : libraryGradients.featureLight }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Continuar ${book.title}`}
        onPress={read} style={({ pressed }) => [s.readingAction, pressed && s.pressed]}>
        <View style={[s.readingCover, { backgroundColor: colors.inset }]}><Cover uri={book.cover} title={book.title} small /></View>
        <View style={s.readingInfo}>
          <Text numberOfLines={2} style={[s.readingTitle, { color: colors.text }]}>{book.title}</Text>
          <Text numberOfLines={1} style={[s.detail, { color: colors.secondary }]}>
            {[context ?? book.detail, book.offline ? 'Offline' : book.book ? '' : 'Arquivo indisponível'].filter(Boolean).join(' · ') || book.format.toUpperCase()}</Text>
          <View style={s.readingProgress}>
            <View style={s.readingLine}><LibraryProgress value={percent} label={`Leitura de ${book.title}`} /></View>
            <Text style={[s.percent, { color: colors.secondary }]}>{percent}%</Text>
          </View>
          <View style={[s.readingLink, { backgroundColor: colors.editorial }]}>
            <Lucide name="book-open" size={17} color={colors.onEditorial} accessible={false} />
            <Text style={[s.linkText, { color: colors.onEditorial }]}>Continuar</Text>
          </View>
        </View>
      </Pressable>
      <LibraryIconButton icon="x" label={`Remover ${book.title} de Continuar lendo`} onPress={dismiss} size={15} style={s.dismiss} />
    </View>
  );
}

const s = StyleSheet.create({
  fillImage: { width: '100%', height: '100%' },
  thumbnail: { aspectRatio: 2 / 3, overflow: 'hidden', borderRadius: 12 },
  coverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 10 },
  coverName: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  availability: { position: 'absolute', right: 7, bottom: 7, padding: 4, borderRadius: 4 },
  caption: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 3 },
  captionText: { flex: 1, paddingTop: 6, paddingBottom: 6, gap: 3 },
  bookTitle: { fontSize: 15, lineHeight: 19, fontWeight: '700', letterSpacing: -0.25 },
  detail: { fontSize: 12, lineHeight: 17 },
  readingCard: { borderRadius: libraryMetrics.radius.card, overflow: 'hidden' },
  readingAction: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 14, flex: 1 },
  readingCover: { width: '29%', maxWidth: 104, aspectRatio: 2 / 3, borderRadius: 8, overflow: 'hidden' },
  readingInfo: { flex: 1, gap: 5 },
  readingTitle: { fontSize: 19, lineHeight: 23, letterSpacing: -0.45, fontWeight: '800', paddingRight: 30 },
  readingProgress: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  readingLine: { flex: 1 },
  percent: { fontVariant: ['tabular-nums'], fontSize: 12, fontWeight: '700' },
  readingLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7, marginTop: 5, minHeight: 40, paddingHorizontal: 14, borderRadius: libraryMetrics.radius.control },
  linkText: { fontSize: 14, fontWeight: '800' },
  dismiss: { position: 'absolute', right: 0, top: 0 },
  pressed: { opacity: 0.8 },
});
