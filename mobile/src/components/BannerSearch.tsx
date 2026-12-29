import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { bannerFits } from '../lib/bannerFraming';
import { mangaSearchTitle, searchMangaBanners, type MangaBanner } from '../lib/mangaBanners';
import { newLibraryId } from '../lib/organization';
import { FormField } from './AccountForm';

/** Guarda o banner no aparelho, junto das outras imagens escolhidas. */
async function keepBanner(url: string) {
  const folder = new Directory(Paths.document, 'librio-editorial-art');
  folder.create({ intermediates: true, idempotent: true });
  const extension = url.match(/\.(png|jpe?g|webp)$/i)?.[1].toLowerCase() ?? 'jpg';
  const target = new File(folder, newLibraryId() + '.' + extension);
  try {
    await File.downloadFileAsync(url, target);
    if (!target.size) throw new Error();
    return target.uri;
  } catch {
    if (target.exists) target.delete();
    throw new Error('Não foi possível baixar este banner. Confira sua conexão.');
  }
}

/** Banners de mangá do AniList. A busca só acontece ao pedir e leva apenas o título. */
export function BannerSearch({ title, onPick }: { title: string; onPick: (uri: string) => void }) {
  const { colors } = useLibraryTheme();
  const [query, setQuery] = useState(() => mangaSearchTitle(title));
  const [found, setFound] = useState<MangaBanner[]>();
  const [busy, setBusy] = useState<'search' | 'save'>();
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function run(kind: 'search' | 'save', task: (signal: AbortSignal) => Promise<void>) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(kind);
    setError('');
    try { await task(controller.signal); }
    catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Tente de novo.'); }
    finally { if (!controller.signal.aborted) setBusy(undefined); }
  }
  const search = () => {
    if (query.trim().length < 2) return;
    void run('search', async (signal) => {
      const results = await searchMangaBanners(query, signal);
      if (!signal.aborted) setFound(results);
    });
  };
  const pick = (image: string) => void run('save', async (signal) => {
    const uri = await keepBanner(image);
    if (signal.aborted) new File(uri).delete();
    else onPick(uri);
  });

  return <View accessibilityLabel="Buscar banner de mangá" style={s.stack}>
    <FormField label="Título no AniList" value={query} maxLength={120} returnKeyType="search" onChangeText={setQuery} onSubmitEditing={search} />
    <LibraryButton label={busy === 'search' ? 'Buscando…' : 'Buscar'} accessibleName="Buscar no AniList" icon="search" disabled={!!busy || query.trim().length < 2} onPress={search} />
    <Text style={[libraryType.caption, s.hint, { color: colors.muted }]}>O AniList só tem mangás e recebe apenas o título acima. Para livros e outros quadrinhos, escolha uma imagem sua.</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.danger }]}>{error}</Text>}
    {found?.length === 0 && <Text style={[libraryType.body, { color: colors.secondary }]}>Nenhum banner encontrado. Tente o título original.</Text>}
    {found?.map((item) => <BannerResult key={item.id} item={item} busy={!!busy} onPick={pick} />)}
  </View>;
}

function BannerResult({ item, busy, onPick }: { item: MangaBanner; busy: boolean; onPick: (image: string) => void }) {
  const { colors } = useLibraryTheme();
  const [size, setSize] = useState<{ width: number; height: number }>();
  useEffect(() => {
    let active = true;
    Image.getSize(item.image, (width, height) => { if (active) setSize({ width, height }); }, () => {});
    return () => { active = false; };
  }, [item.image]);
  const small = !!size && !bannerFits(size.width, size.height);
  const disabled = busy || !size || small;
  return <View style={[s.result, { backgroundColor: colors.inset }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Usar o banner de ${item.title}`} accessibilityState={{ disabled }} disabled={disabled}
      onPress={() => onPick(item.image)} style={({ pressed }) => pressed && s.pressed}>
      <Image source={{ uri: item.image }} resizeMode="cover" resizeMethod="scale" style={[s.image, small && s.small]} />
    </Pressable>
    <View style={s.row}>
      <View style={s.fill}>
        <Text numberOfLines={2} style={[libraryType.label, { color: colors.text }]}>{item.title}</Text>
        {small && <Text style={[libraryType.caption, { color: colors.muted }]}>Pequeno demais para o card</Text>}
      </View>
      <LibraryIconButton label={`Ver ${item.title} no AniList`} icon="external-link" size={18} onPress={() => void Linking.openURL(item.page).catch(() => {})} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  stack: { gap: 12 }, hint: { fontSize: 13, lineHeight: 19 }, fill: { flex: 1, minWidth: 0 }, pressed: { opacity: 0.75 },
  result: { borderRadius: 14, overflow: 'hidden' }, image: { width: '100%', aspectRatio: 17 / 4 }, small: { opacity: 0.4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingVertical: 2 },
});
