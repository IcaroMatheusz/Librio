import { memo, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { LibraryIconButton, LibraryProgress, libraryGradients, libraryInk, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { getBookCoverUrl } from '../lib/library';
import type { VolumeCardModel } from '../lib/volumeShelf';
import { BannerArt } from './EditorialBanner';

function useVolumeCover({ cover, coverBook }: VolumeCardModel, needed: boolean) {
  const [failedCover, setFailedCover] = useState<string>();
  const [signed, setSigned] = useState<{ key: string; uri: string }>();
  const cachedCover = cover !== failedCover ? cover : undefined;
  const coverKey = coverBook?.id + ':' + coverBook?.cover_url;
  useEffect(() => {
    if (!needed || cachedCover || !coverBook?.cover_url) return;
    let active = true;
    void getBookCoverUrl(coverBook).then((uri) => {
      if (active && uri) setSigned({ key: coverKey, uri });
    }).catch(() => {});
    return () => { active = false; };
  }, [needed, cachedCover, coverBook, coverKey]);

  const representative = cachedCover || (signed?.key === coverKey && signed.uri !== failedCover ? signed.uri : undefined);
  return { representative, onError: () => setFailedCover(representative) };
}

function VolumeArtwork({ card }: { card: VolumeCardModel }) {
  const { collection } = card;
  const [failedBanner, setFailedBanner] = useState<string>();
  const banner = collection.banner !== failedBanner ? collection.banner : undefined;
  const { representative, onError } = useVolumeCover(card, !banner);
  return <View style={s.artwork}>
    {banner ? <BannerArt uri={banner} frame={collection.bannerFrame} shade={false} onImageError={setFailedBanner} /> :
      representative ? <>
        <BannerArt uri={representative} blur />
        <Image accessible={false} resizeMode="contain" source={{ uri: representative }} style={s.cover}
          onError={onError} />
      </> : <Lucide name="library-big" size={30} color={libraryInk.yellow} accessible={false} />}
  </View>;
}

export const VolumeCard = memo(function VolumeCard({ card, width, onOpen, onMenu, result = false }: {
  card: VolumeCardModel; width: number; onOpen: (card: VolumeCardModel['collection']) => void;
  onMenu: (card: VolumeCardModel['collection']) => void; result?: boolean;
}) {
  const { colors } = useLibraryTheme();
  const { collection, chapterCount, progress } = card;
  const chapters = chapterCount + (chapterCount === 1 ? ' capítulo' : ' capítulos');
  return <View style={{ width }}>
    <Pressable accessibilityRole="button" accessibilityLabel={(result ? 'Volume personalizado: ' : '') + collection.title}
      accessibilityHint={chapters + (progress ? ', ' + progress + '% lido' : '')}
      onPress={() => onOpen(collection)} onLongPress={() => onMenu(collection)}
      style={({ pressed }) => pressed && s.pressed}>
      <VolumeArtwork card={card} />
      <View style={s.caption}>
        <Text numberOfLines={2} style={[s.name, { color: colors.text }]}>{collection.title}</Text>
        <Text style={[libraryType.caption, { color: colors.secondary }]}>{result ? 'Volume personalizado · ' : ''}{chapters}</Text>
        {!!progress && <View style={s.progress}>
          <View style={s.track}><LibraryProgress value={progress} label={'Progresso de ' + collection.title} /></View>
          <Text style={[s.progressLabel, { color: colors.muted }]}>{progress}%</Text>
        </View>}
      </View>
    </Pressable>
    <LibraryIconButton label={'Opções de ' + collection.title} icon="ellipsis" color={colors.muted}
      style={[s.menu, { top: width * 10 / 16 + 2 }]} onPress={() => onMenu(collection)} />
  </View>;
});

/** Compact volume for the shelf: covers stacked beside the title. */
export const VolumeRow = memo(function VolumeRow({ card, width, onOpen, onMenu }: {
  card: VolumeCardModel; width: number; onOpen: (card: VolumeCardModel['collection']) => void;
  onMenu: (card: VolumeCardModel['collection']) => void;
}) {
  const { colors } = useLibraryTheme();
  const { collection, chapterCount, progress, nextCover } = card;
  const { representative, onError } = useVolumeCover(card, true);
  const summary = chapterCount + (chapterCount === 1 ? ' capítulo' : ' capítulos') + (progress ? ', ' + progress + '% lido' : '');
  return <View style={[s.row, { width, backgroundColor: colors.surface }]}>
    <Pressable accessibilityRole="button" accessibilityLabel={collection.title} accessibilityHint={summary}
      onPress={() => onOpen(collection)} onLongPress={() => onMenu(collection)} android_ripple={{ color: colors.border }}
      style={({ pressed }) => [s.rowAction, pressed && s.pressed]}>
      <View style={s.stack}>
        {!!nextCover && nextCover !== representative && <Image accessible={false} source={{ uri: nextCover }} style={[s.sheet, s.sheetBehind]} />}
        {representative ? <Image accessible={false} source={{ uri: representative }} onError={onError} style={s.sheet} /> :
          <View style={[s.sheet, s.sheetEmpty]}><Lucide name="library-big" size={22} color={libraryInk.yellow} accessible={false} /></View>}
      </View>
      <View style={s.rowCopy}>
        <Text numberOfLines={2} style={[s.name, { color: colors.text }]}>{collection.title}</Text>
        <Text style={[libraryType.caption, { color: colors.secondary }]}>{summary}</Text>
        {!!progress && <LibraryProgress value={progress} label={'Progresso de ' + collection.title} />}
      </View>
    </Pressable>
    <LibraryIconButton label={'Opções de ' + collection.title} icon="ellipsis" color={colors.muted} onPress={() => onMenu(collection)} />
  </View>;
});

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, overflow: 'hidden' },
  rowAction: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingRight: 0 },
  rowCopy: { flex: 1, gap: 4 },
  stack: { width: 70, height: 78 },
  sheet: { width: 52, height: 78, borderRadius: 5 },
  sheetBehind: { position: 'absolute', left: 24, top: 6, width: 44, height: 66, opacity: 0.7 },
  sheetEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.cover },
  artwork: { width: '100%', aspectRatio: 16 / 10, overflow: 'hidden', borderRadius: 14, justifyContent: 'center', alignItems: 'center',
    backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.cover },
  cover: { width: '100%', height: '100%' },
  caption: { paddingTop: 8, paddingRight: 42, gap: 3 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  menu: { position: 'absolute', right: 0 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, maxWidth: 164 },
  track: { flex: 1 },
  progressLabel: { fontSize: 12, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.86 },
});
