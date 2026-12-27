import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { AppSheet } from './AppSheet';
import { LoadingIndicator } from './Loading';
import { Wizard } from './Wizard';
import { VolumeCard } from './VolumeCard';
import { SegmentControl } from './SegmentControl';
import { useResponsiveLayout } from './atoms';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { findVolumes, volumeLayout, volumeSortOptions, type VolumeCardModel, type VolumeSort } from '../lib/volumeShelf';
import type { Collection } from '../lib/organization';

const modes = [{ value: 'grid', label: 'Grade' }, { value: 'list', label: 'Lista' }] as const;

export function VolumeDirectory({ cards, ready, failed, onBack, onCreate, onOpen, onMenu, onCloud }: {
  cards: VolumeCardModel[]; ready: boolean; failed: boolean; onBack: () => void; onCreate: () => void;
  onOpen: (volume: Collection) => void; onMenu: (volume: Collection) => void; onCloud?: () => void;
}) {
  const { colors } = useLibraryTheme();
  const { contentWidth, contentPadding, cardGap, maxContentWidth } = useResponsiveLayout();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<VolumeSort>('recent');
  const [sorting, setSorting] = useState(false);
  const [mode, setMode] = useState<'grid' | 'list'>('grid');
  const visible = useMemo(() => findVolumes(cards, query, sort), [cards, query, sort]);
  const layout = volumeLayout(contentWidth, cardGap);
  const columns = mode === 'grid' ? layout.columns : 1;
  const width = mode === 'grid' ? layout.cardWidth : Math.min(contentWidth, 720);
  const activeSort = volumeSortOptions.find(({ value }) => value === sort)?.label ?? 'Última leitura';
  const total = cards.length + (cards.length === 1 ? ' volume' : ' volumes');
  const header = <View style={s.header}>
    <View style={s.toolbar}>
      <LibraryButton label="Voltar" icon="arrow-left" variant="quiet" onPress={onBack} />
      {onCloud && <LibraryIconButton icon="cloud" label="Gerenciar volumes na nuvem" onPress={onCloud} />}
    </View>
    <View style={s.toolbar}>
      <View style={s.identity}>
        <Text accessibilityRole="header" style={[libraryType.title, { color: colors.text }]}>Meus volumes</Text>
        {ready && <Text accessibilityLiveRegion="polite" style={[libraryType.caption, { color: colors.secondary }]}>
          {query.trim() ? visible.length + ' de ' + total : total}
        </Text>}
      </View>
      <LibraryButton icon="plus" label="Criar volume" disabled={!ready} onPress={onCreate} />
    </View>
    <View style={[s.search, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Lucide name="search" size={18} color={colors.muted} accessible={false} />
      <TextInput style={[s.input, { color: colors.text }]} accessibilityLabel="Buscar volumes por nome" value={query} onChangeText={setQuery}
        placeholder="Buscar volumes por nome" placeholderTextColor={colors.muted} autoCorrect={false} returnKeyType="search" />
      {!!query && <LibraryIconButton icon="x" label="Limpar busca de volumes" onPress={() => setQuery('')} />}
    </View>
    <View style={s.toolbar}>
      <SegmentControl label="Visualização dos volumes" options={modes} value={mode} onChange={setMode} />
      <LibraryButton label={'Ordenar por ' + activeSort.toLocaleLowerCase('pt-BR')} icon="arrow-down-up" variant="quiet" onPress={() => setSorting(true)} />
    </View>
  </View>;

  return <>
    <FlatList key={columns} numColumns={columns} ListHeaderComponent={header} data={visible}
      keyExtractor={({ collection }) => collection.id} keyboardShouldPersistTaps="handled"
      initialNumToRender={4} maxToRenderPerBatch={4} windowSize={7}
      columnWrapperStyle={columns > 1 ? { gap: cardGap } : undefined}
      contentContainerStyle={[s.content, { maxWidth: maxContentWidth, paddingHorizontal: contentPadding }]}
      ListEmptyComponent={!ready && !failed ? <LoadingIndicator label="Carregando volumes…" /> :
        <View style={[s.empty, { backgroundColor: colors.surface }]}>
          <Wizard mood={failed ? 'sad' : query.trim() ? 'confused' : 'winking'} />
          <Text style={[libraryType.section, { color: colors.text }]}>{failed ? 'Volumes indisponíveis' : query.trim() ? 'Nenhum volume encontrado' : 'Sua coleção começa aqui'}</Text>
          <Text style={[libraryType.body, { color: colors.secondary }]}>{failed ? 'Volte à estante e tente novamente.'
            : query.trim() ? 'Tente outro nome para encontrar o volume.' : 'Reúna obras do acervo em um volume e defina a ordem de leitura.'}</Text>
        </View>}
      renderItem={({ item }) => <View style={[s.card, columns === 1 && s.center]}>
        <VolumeCard card={item} width={width} onOpen={onOpen} onMenu={onMenu} />
      </View>} />
    {sorting && <AppSheet title="Ordenar volumes" visible onClose={() => setSorting(false)}>
      {volumeSortOptions.map(({ value, label }) => <LibraryButton key={value} label={label}
        icon={value === sort ? 'check' : undefined} variant={value === sort ? 'secondary' : 'quiet'}
        onPress={() => { setSort(value); setSorting(false); }} />)}
    </AppSheet>}
  </>;
}

const s = StyleSheet.create({
  content: { alignSelf: 'center', width: '100%', paddingTop: 8, paddingBottom: 30 },
  header: { gap: 12, paddingBottom: 18 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  identity: { flexShrink: 1, gap: 3 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 12, paddingRight: 2, borderWidth: StyleSheet.hairlineWidth, borderRadius: 9 },
  input: { flex: 1, minHeight: 44, fontSize: 15, paddingRight: 8 },
  card: { marginBottom: 20 },
  center: { alignSelf: 'center' },
  empty: { alignItems: 'center', padding: 18, borderRadius: 12, gap: 6 },
});
