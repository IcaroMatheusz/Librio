import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BookIcon, Screen, useResponsiveLayout } from '../src/components/atoms';
import { AppSheet, useFeedback } from '../src/components/AppSheet';
import { CollectionForm, EditorialImage, WorkEditor } from '../src/components/EditorialForms';
import { LibraryButton, LibraryIconButton, LibraryProgress, libraryGradients, libraryInk, libraryType, useLibraryTheme } from '../src/design/libraryTheme';
import { readVolumeCatalog } from '../src/lib/cloudShelf';
import { editionLookup, loadEditorialShelf, readingTarget, type EditorialEntry } from '../src/lib/editorialShelf';
import { getBookCoverUrl } from '../src/lib/library';
import { aggregateProgress, changeOrganization, emptyOrganization, newLibraryId, saveCollection, type Collection, type Editorial, type ReadingContext } from '../src/lib/organization';
import { getShelfUserId } from '../src/lib/supabase';
import { refreshLocalEditorial } from '../src/lib/local';
import { generateLocalCover } from '../src/lib/localCovers';
import { catalogReference } from '../src/lib/publicBibliography';
import type { Book } from '../src/lib/types';

function useCoverArt(uri?: string, book?: Book, local?: EditorialEntry['local']) {
  const [remote, setRemote] = useState<{ id: string; uri: string }>();
  const identity = local?.uri ?? book?.id;
  useEffect(() => {
    if (uri || !identity || (!local && !book?.cover_url)) return;
    const controller = new AbortController();
    void (async () => {
      const generated = local ? await generateLocalCover(local, controller.signal).catch(() => undefined) : undefined;
      if (controller.signal.aborted) return;
      const artwork = generated || (book?.cover_url ? await getBookCoverUrl(book).catch(() => null) : undefined);
      if (!controller.signal.aborted && artwork) setRemote({ id: identity, uri: artwork });
    })().catch(() => {});
    return () => controller.abort();
  }, [book, identity, local, uri]);
  return uri || (identity === remote?.id ? remote?.uri : undefined);
}

function CoverArt({ uri, book, grid }: { uri?: string; book?: Book; grid?: boolean }) {
  const artwork = useCoverArt(uri, book);
  return <EditorialImage uri={artwork} size={grid ? 'grid' : 'row'} />;
}

export default function Details() {
  const { kind, id, offline, selected } = useLocalSearchParams<{ kind?: string; id?: string; offline?: string; selected?: string }>();
  const guest = offline === '1';
  const { colors } = useLibraryTheme();
  const { contentPadding, contentWidth, cardGap, maxContentWidth, columns, isTablet } = useResponsiveLayout();
  const notify = useFeedback();
  const [account, setAccount] = useState<string>();
  const [data, setData] = useState<{ organization: typeof emptyOrganization; entries: EditorialEntry[]; legacy: Collection[] }>();
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<Collection>();
  const [edit, setEdit] = useState<Editorial>();
  const [gridPreference, setGridPreference] = useState<boolean>();
  const [menu, setMenu] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const grid = gridPreference ?? kind === 'series';

  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    void (async () => {
      const user = guest ? undefined : await getShelfUserId();
      const [shelf, volumes] = await Promise.all([loadEditorialShelf(user), user ? readVolumeCatalog(user) : []]);
      if (!active) return;
      setAccount(user);
      setData({ ...shelf, legacy: volumes.map((volume) => ({
        id: 'remote-volume:' + volume.id, kind: 'volume', title: volume.title, author: volume.author,
        members: [...volume.chapters].sort((a, b) => a.chapter_number - b.chapter_number)
          .map(({ book_id }) => ({ work: 'cloud:' + book_id })),
      })) });
    })().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [guest]));

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const lookup = useMemo(() => editionLookup(entries), [entries]);
  const allGroups = useMemo(() => {
    const saved = data?.organization.groups ?? [];
    const overridden = new Set(saved.map(({ id }) => id));
    return [...saved, ...(data?.legacy ?? []).filter(({ id }) => !overridden.has(id))];
  }, [data]);
  const group = allGroups.find((entry) => entry.id === id);
  const work = kind === 'work' ? entries.find((entry) => entry.key === id) : undefined;
  const members = useMemo(() => [...new Map((group?.members ?? []).map((member) => {
    const work = lookup.get(member.work)?.key ?? member.work;
    return [work, { ...member, work }];
  })).values()], [group, lookup]);
  const available = members.flatMap(({ work }) => lookup.get(work) ? [lookup.get(work)!] : []);
  const mostRecent = [...available].filter(({ checkpoint }) => checkpoint.percent < 100 && checkpoint.lastReadAt)
    .sort((a, b) => (b.checkpoint.lastReadAt ?? 0) - (a.checkpoint.lastReadAt ?? 0))[0];
  const next = mostRecent ?? available.find(({ checkpoint }) => checkpoint.percent < 100) ?? available[0];
  const primary = work ?? next;
  const editorial = work?.editorial ?? group;
  const featured = work ?? available.find((item) => item.cover || item.book?.cover_url || item.local);
  const heroCover = useCoverArt(editorial?.cover || featured?.cover, featured?.book, featured?.local);
  const inspect = work?.local ?? featured?.local;
  useEffect(() => {
    if (!inspect) return;
    let current = true;
    void refreshLocalEditorial(inspect).then(async (updated) => {
      if (!updated || !current) return;
      const shelf = await loadEditorialShelf(account);
      if (current) setData((previous) => previous && { ...previous, entries: shelf.entries });
    }).catch(() => {});
    return () => { current = false; };
  }, [account, inspect]);
  const progress = work ? work.checkpoint.percent : aggregateProgress(available.map(({ checkpoint }) => checkpoint.percent));
  const list = kind === 'volumes' ? allGroups.filter(({ kind }) => kind === 'volume') : [];
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/library', params: { offline } });
  const collectionsFor = work && allGroups.filter(({ members }) => members.some(({ work: member }) =>
    member === work.key || work.linked && member === 'cloud:' + work.book?.id));

  function read(entry: EditorialEntry, collection = group) {
    const context: ReadingContext | undefined = collection ? { kind: collection.kind, id: collection.id } : undefined;
    router.push({ pathname: '/reader/[id]', params: readingTarget(entry, guest, context) });
  }
  function openGroup(group: Collection) {
    router.push({ pathname: '/details', params: { kind: group.kind, id: group.id, offline } });
  }
  function newGroup(kind: Collection['kind']) {
    setForm({ id: newLibraryId(), kind, title: '', members: (work?.key ?? selected) ? [{ work: (work?.key ?? selected)! }] : [] });
  }
  async function save(group: Collection) {
    const organization = await changeOrganization(account, (draft) => saveCollection(draft, group));
    setData((previous) => previous && { ...previous, organization });
    if (work || kind === 'volumes') openGroup(group);
  }
  async function saveWork(fields: Editorial) {
    if (!work || !Object.keys(fields).length) return;
    const organization = await changeOrganization(account, (draft) => { draft.edits[work.key] = { ...draft.edits[work.key], ...fields }; });
    const shelf = await loadEditorialShelf(account);
    setData((previous) => previous && { ...previous, ...shelf, organization });
  }
  function removeGroup(group: Collection) {
    notify(group.kind === 'series' ? 'Desagrupar série?' : 'Excluir volume?',
      'As obras e o progresso continuam na biblioteca.', { label: 'Confirmar', run: () => {
        void changeOrganization(account, (draft) => { draft.groups = draft.groups.filter(({ id }) => id !== group.id); })
          .then(back).catch(() => notify('Não foi possível remover o agrupamento'));
      } });
  }

  const top = <View style={s.header}>
    <View style={s.toolbar}>
      <LibraryButton label="Voltar" icon="arrow-left" variant="quiet" onPress={back} />
      {editorial && <LibraryIconButton label={group ? 'Opções da coleção' : 'Opções da obra'} icon="ellipsis" onPress={() => setMenu(true)} />}
    </View>
    {kind === 'volumes' ? <>
      <Text accessibilityRole="header" style={[libraryType.title, { color: colors.text }]}>Meus volumes</Text>
      <View style={s.actions}>
        {data && <LibraryButton label="Criar volume" icon="plus" onPress={() => newGroup('volume')} />}
        {account && <LibraryButton label="Gerenciar volumes na nuvem" icon="cloud" variant="secondary" onPress={() => router.push('/volumes')} />}
      </View>
      {!list.length && data && <Text style={[libraryType.body, { color: colors.secondary }]}>Escolha obras do seu acervo e defina a ordem de leitura.</Text>}
    </> : editorial ? <>
      <View style={[s.hero, isTablet && s.heroTall]}>
        {(editorial.banner || heroCover) && <Image accessible={false} source={{ uri: editorial.banner || heroCover }}
          resizeMode="cover" blurRadius={editorial.banner ? 0 : 16} style={[StyleSheet.absoluteFill, s.heroImage]} />}
        <View style={[StyleSheet.absoluteFill, s.heroShade]} />
        <EditorialImage uri={heroCover} size={isTablet ? 'hero-wide' : 'hero'} />
        <View style={s.fill}>
          {group && <Text style={[libraryType.caption, { color: libraryInk.yellow }]}>{group.kind === 'series' ? 'Série' : 'Volume'}</Text>}
          <Text accessibilityRole="header" style={[libraryType.title, s.heroTitle, isTablet && s.heroTitleWide]}>{editorial.title}</Text>
          {!!editorial.author && <Text style={[libraryType.body, { color: libraryInk.white }]}>{editorial.author}</Text>}
          <Text style={[libraryType.caption, { color: libraryInk.softOnHero }]}>{group
            ? `${members.length} ${group.kind === 'series' ? 'edições no acervo' : 'capítulos'}`
            : [work?.format.toUpperCase(), work?.offline ? 'Disponível offline' : work?.book ? 'Na nuvem' : 'Arquivo indisponível',
              work?.format !== 'epub' && work?.checkpoint.pageCount && work.checkpoint.pageCount + ' páginas',
              work?.category].filter(Boolean).join(' · ')}</Text>
          {[editorial.publisher, editorial.date || editorial.year].some(Boolean) && <Text style={[libraryType.caption, { color: libraryInk.softOnHero }]}>
            {[editorial.publisher, editorial.date || editorial.year].filter(Boolean).join(' · ')}
          </Text>}
        </View>
      </View>
      <View style={s.actions}>
        {primary && <LibraryButton label={primary.checkpoint.percent > 0 && primary.checkpoint.percent < 100 ? 'Continuar leitura' : 'Ler'} icon="book-open" onPress={() => read(primary)} />}
        {progress !== undefined && <View style={s.progress}>
          <Text style={[libraryType.caption, { color: colors.secondary }]}>{progress}% lido</Text>
          <LibraryProgress value={progress} label="Progresso de leitura" />
        </View>}
      </View>
      {!!editorial.description && <View style={s.synopsis}>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Sobre</Text>
        <Text numberOfLines={expanded ? undefined : 3} style={[libraryType.body, { color: colors.secondary }]}>{editorial.description}</Text>
        {editorial.description.length > 130 && <LibraryButton label={expanded ? 'Recolher descrição' : 'Ler descrição'}
          variant="quiet" onPress={() => setExpanded(!expanded)} />}
      </View>}
      {group && !!members.length && <View style={s.toolbar}>
        <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>{group.kind === 'series' ? 'Edições' : 'Capítulos'}</Text>
        <LibraryButton label={grid ? 'Exibir lista' : 'Exibir miniaturas'} icon={grid ? 'list' : 'grid-2x2'} variant="quiet" onPress={() => setGridPreference(!grid)} />
      </View>}
    </> : <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.secondary }]}>{failed || data ? 'Conteúdo indisponível.' : 'Carregando…'}</Text>}
  </View>;

  const numberColumns = grid ? columns : 1;
  const rowWidth = (contentWidth - cardGap * (numberColumns - 1)) / numberColumns;
  return <Screen>
    <FlatList key={numberColumns} numColumns={numberColumns} ListHeaderComponent={top}
      columnWrapperStyle={numberColumns > 1 ? { gap: cardGap } : undefined}
      contentContainerStyle={[s.page, { paddingHorizontal: contentPadding, maxWidth: maxContentWidth }]}
      data={kind === 'volumes' ? list.map((entry) => ({ work: entry.id, issue: undefined })) : members}
      keyExtractor={({ work }) => work}
      renderItem={({ item, index }) => {
        const entry = lookup.get(item.work);
        const collection = kind === 'volumes' ? list[index] : undefined;
        const card = entry ?? (collection && collection.members.map(({ work }) => lookup.get(work)).find((work) => work?.cover || work?.book?.cover_url));
        const art = collection?.cover || card?.cover;
        const progress = collection ? aggregateProgress(collection.members.flatMap(({ work }) => {
          const item = lookup.get(work);
          return item ? [item.checkpoint.percent] : [];
        })) : entry?.checkpoint.percent;
        return <Pressable accessibilityRole="button" disabled={!entry && !collection}
          onPress={() => collection ? openGroup(collection) : entry && read(entry)}
          style={[s.item, { backgroundColor: grid ? colors.background : colors.surface, width: rowWidth }, grid && s.gridItem]}>
          {grid || art || card?.book?.cover_url ? <CoverArt uri={art} book={card?.book} grid={grid} /> : <BookIcon color={colors.accent} />}
          <View style={[s.fill, grid && s.gridCaption]}>
            <Text numberOfLines={2} style={[libraryType.label, { color: colors.text }]}>{collection?.title ?? entry?.title ?? 'Obra indisponível'}</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>{collection ? `${collection.members.length} capítulos`
              : entry ? [item.issue ? '#' + item.issue : group?.kind === 'volume' ? String(index + 1) : '',
                entry.offline ? 'Offline' : entry.book ? 'Nuvem' : 'Indisponível', entry.checkpoint.percent === 100 ? 'Concluída' : progress ? `${progress}% lido` : 'Não iniciada']
                .filter(Boolean).join(' · ') : ''}</Text>
            {!!progress && <LibraryProgress value={progress} label="Progresso" />}
          </View>
        </Pressable>;
      }} />
    {menu && <AppSheet title={group ? 'Opções da coleção' : 'Opções da obra'} visible onClose={() => setMenu(false)}>
      {catalogReference(editorial?.reference) && <LibraryButton label="Ver ficha na Open Library" icon="external-link" variant="quiet" onPress={() => {
        const url = catalogReference(editorial?.reference);
        if (url) void Linking.openURL(url).catch(() => {});
      }} />}
      {work && <>
          <LibraryButton label="Editar metadados" icon="pencil" variant="secondary" onPress={() => { setMenu(false); setEdit(work.editorial); }} />
          <LibraryButton label="Gerenciar obra e cópias" icon="layers" variant="quiet" onPress={() => {
            setMenu(false); router.navigate({ pathname: '/library', params: { offline, manage: work.key } });
          }} />
          <LibraryButton label="Criar série com esta obra" variant="quiet" onPress={() => { setMenu(false); newGroup('series'); }} />
          <LibraryButton label="Criar volume com esta obra" variant="quiet" onPress={() => { setMenu(false); newGroup('volume'); }} />
          {allGroups.filter(({ kind }) => kind === 'volume').map((volume) => <LibraryButton key={volume.id}
            label={(collectionsFor?.includes(volume) ? 'Abrir ' : 'Adicionar a ') + volume.title} variant="quiet" onPress={() => {
              setMenu(false);
              if (collectionsFor?.includes(volume)) openGroup(volume);
              else setForm({ ...volume, members: [...volume.members, { work: work.key }] });
            }} />)}
          {collectionsFor?.filter(({ kind }) => kind === 'series').map((series) => <LibraryButton key={series.id}
            label={series.title} variant="quiet" onPress={() => { setMenu(false); openGroup(series); }} />)}
      </>}
      {group && <>
        <LibraryButton label={group.kind === 'series' ? 'Editar série' : 'Editar volume'} icon="pencil" variant="secondary"
          onPress={() => { setMenu(false); setForm(group); }} />
        {!group.id.startsWith('remote-volume:') && <LibraryButton label={group.kind === 'series' ? 'Desagrupar' : 'Excluir volume'} variant="quiet"
          onPress={() => { setMenu(false); removeGroup(group); }} />}
      </>}
    </AppSheet>}
    {!!form && <CollectionForm key={form.id} group={form} entries={entries} close={() => setForm(undefined)} save={save} />}
    {!!edit && <WorkEditor initial={edit} close={() => setEdit(undefined)} save={saveWork} />}
  </Screen>;
}

const s = StyleSheet.create({
  page: { alignSelf: 'center', width: '100%', paddingTop: 12, paddingBottom: 32 },
  header: { alignItems: 'stretch', gap: 14, paddingBottom: 14 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  hero: { flexDirection: 'row', alignItems: 'flex-end', padding: 16, gap: 14, borderRadius: 13, overflow: 'hidden',
    backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.hero, minHeight: 214 },
  heroTall: { minHeight: 300, padding: 26, gap: 20 },
  heroTitle: { color: libraryInk.white },
  heroTitleWide: { fontSize: 40, lineHeight: 46 },
  heroImage: { width: '100%', height: '100%' },
  heroShade: { backgroundColor: 'rgba(17,18,30,0.58)', backgroundImage: 'linear-gradient(0deg, #161726 0%, rgba(27,25,43,0.15) 100%)' },
  fill: { flex: 1, gap: 4, minWidth: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14 },
  progress: { gap: 5, maxWidth: 260, minWidth: 110, flex: 1 },
  synopsis: { gap: 6, alignItems: 'flex-start', maxWidth: 740 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 60, borderRadius: 10, marginBottom: 8 },
  gridItem: { flexDirection: 'column', alignItems: 'stretch', padding: 0, gap: 5, marginBottom: 16 },
  gridCaption: { flex: 0, minHeight: 47 },
});
