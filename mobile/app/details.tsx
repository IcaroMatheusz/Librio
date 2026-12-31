import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BookIcon, Screen, useResponsiveLayout } from '../src/components/atoms';
import { AppSheet, useFeedback } from '../src/components/AppSheet';
import { NotebookPanel } from '../src/components/notebook/NotebookPanel';
import { useNotebook } from '../src/lib/useNotebook';
import { MainMenu } from '../src/components/MainMenu';
import { ShelfAccess } from '../src/components/ShelfAccess';
import { CollectionForm, EditorialImage, WorkEditor, type CollectionSection } from '../src/components/EditorialForms';
import { EditorialBanner } from '../src/components/EditorialBanner';
import { TitleLogo } from '../src/components/TitleLogo';
import { VolumeDirectory } from '../src/components/VolumeDirectory';
import { LibraryButton, LibraryIconButton, LibraryProgress, libraryInk, libraryType, useLibraryTheme, type LibraryIcon } from '../src/design/libraryTheme';
import { Lucide } from '@react-native-vector-icons/lucide';
import { deleteCloudVolume, readVolumeCatalog, refreshVolumeCatalog, type ShelfVolume } from '../src/lib/cloudShelf';
import { editionLookup, loadEditorialShelf, readingTarget, type EditorialEntry } from '../src/lib/editorialShelf';
import { getBookCoverUrl } from '../src/lib/library';
import { aggregateProgress, changeOrganization, emptyOrganization, newLibraryId, removeCollection, saveCollection, type Collection, type Editorial, type ReadingContext } from '../src/lib/organization';
import { getShelfUserId } from '../src/lib/supabase';
import { refreshLocalEditorial } from '../src/lib/local';
import { generateLocalCover } from '../src/lib/localCovers';
import { catalogReference } from '../src/lib/publicBibliography';
import { readVolumeHistory } from '../src/lib/readingHistory';
import type { Notebook } from '../src/lib/notebook';
import { mergeVolumeCollections, volumeCards } from '../src/lib/volumeShelf';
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

export default function DetailsRoute() {
  const { offline } = useLocalSearchParams<{ offline?: string }>();
  return <ShelfAccess guest={offline === '1'}><Details /></ShelfAccess>;
}

function Details() {
  const { kind, id, offline, selected, options } = useLocalSearchParams<{ kind?: string; id?: string; offline?: string; selected?: string; options?: string }>();
  const guest = offline === '1';
  const { colors } = useLibraryTheme();
  const { contentPadding, contentWidth, cardGap, maxContentWidth, columns, isTablet } = useResponsiveLayout();
  const notify = useFeedback();
  const [account, setAccount] = useState<string>();
  const [data, setData] = useState<{
    organization: typeof emptyOrganization; entries: EditorialEntry[]; legacy: ShelfVolume[]; volumeHistory: Record<string, number>;
  }>();
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<Collection>();
  const [formSection, setFormSection] = useState<CollectionSection>('info');
  const [selectedMenu, setSelectedMenu] = useState<Collection>();
  const [edit, setEdit] = useState<Editorial>();
  const [gridPreference, setGridPreference] = useState<boolean>();
  const [menu, setMenu] = useState(false);
  const [annotating, setAnnotating] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const grid = gridPreference ?? kind === 'series';

  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    void (async () => {
      const user = guest ? undefined : await getShelfUserId();
      const [shelf, legacy, volumeHistory] = await Promise.all([
        loadEditorialShelf(user), user ? readVolumeCatalog(user) : [], readVolumeHistory(user),
      ]);
      if (!active) return;
      setAccount(user);
      setData({ ...shelf, legacy, volumeHistory });
      if (user && kind === 'volumes') {
        void refreshVolumeCatalog(user).then((legacy) => {
          if (active) setData((current) => current && { ...current, legacy });
        }).catch(() => {});
      }
    })().catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [guest, kind]));

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const lookup = useMemo(() => editionLookup(entries), [entries]);
  const allGroups = useMemo(() => {
    const saved = data?.organization.groups ?? [];
    return [...saved.filter(({ kind }) => kind === 'series'), ...mergeVolumeCollections(saved, data?.legacy ?? [])];
  }, [data]);
  const directoryCards = useMemo(() => kind === 'volumes' ? volumeCards(
    allGroups.filter(({ kind }) => kind === 'volume'), lookup, data?.volumeHistory ?? {},
  ) : [], [allGroups, data?.volumeHistory, kind, lookup]);
  const group = allGroups.find((entry) => entry.id === id);
  const work = kind === 'work' ? entries.find((entry) => entry.key === id) : undefined;
  const notebook = useNotebook(account, work?.key);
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
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/library', params: { offline } });
  const collectionsFor = work && allGroups.filter(({ members }) => members.some(({ work: member }) =>
    member === work.key || work.linked && member === 'cloud:' + work.book?.id));
  const actionCollection = selectedMenu ?? group;
  const showMenu = menu || !!selectedMenu || (options === '1' && !!group);
  function closeMenu() {
    setMenu(false); setSelectedMenu(undefined);
    if (options === '1') router.setParams({ options: '' });
  }
  function editCollection(collection: Collection, section: CollectionSection = 'info') {
    closeMenu(); setFormSection(section); setForm(collection);
  }

  function read(entry: EditorialEntry, collection = group) {
    const context: ReadingContext | undefined = collection ? { kind: collection.kind, id: collection.id } : undefined;
    router.push({ pathname: '/reader/[id]', params: readingTarget(entry, guest, context) });
  }
  function openGroup(group: Collection) {
    router.push({ pathname: '/details', params: { kind: group.kind, id: group.id, offline } });
  }
  function newGroup(kind: Collection['kind']) {
    setFormSection('info');
    setForm({ id: newLibraryId(), kind, title: '', members: (work?.key ?? selected) ? [{ work: (work?.key ?? selected)! }] : [] });
  }
  async function save(group: Collection) {
    const isNew = !allGroups.some(({ id }) => id === group.id);
    const organization = await changeOrganization(account, (draft) => saveCollection(draft, group));
    setData((previous) => previous && { ...previous, organization });
    if (work || (kind === 'volumes' && isNew)) openGroup(group);
  }
  async function saveWork(fields: Editorial) {
    if (!work || !Object.keys(fields).length) return;
    const organization = await changeOrganization(account, (draft) => { draft.edits[work.key] = { ...draft.edits[work.key], ...fields }; });
    const shelf = await loadEditorialShelf(account);
    setData((previous) => previous && { ...previous, ...shelf, organization });
  }
  function removeGroup(group: Collection) {
    notify(group.kind === 'series' ? 'Desagrupar série?' : 'Excluir volume?',
      '“' + group.title + '” sairá da estante. As obras, o progresso e as demais coleções serão preservados.',
      { label: group.kind === 'series' ? 'Desagrupar série' : 'Confirmar exclusão', run: () => {
        void (async () => {
          const remoteId = group.id.startsWith('remote-volume:') ? group.id.slice('remote-volume:'.length) : undefined;
          if (remoteId) {
            if (!account) throw new Error('Entre na sua conta para excluir este volume.');
            await deleteCloudVolume(account, remoteId);
          }
          const organization = await changeOrganization(account, (draft) => removeCollection(draft, group.id, group.kind));
          setData((previous) => previous && { ...previous, organization, legacy: previous.legacy.filter(({ id }) => id !== remoteId) });
          if (kind !== 'volumes') back();
        })().catch((error) => notify('Não foi possível remover o agrupamento', error instanceof Error ? error.message : undefined));
      } });
  }

  const top = <View style={s.header}>
    <View style={s.toolbar}>
      <LibraryButton label="Voltar" icon="arrow-left" variant="quiet" onPress={back} />
      {editorial && <LibraryIconButton label={group ? 'Opções da coleção' : 'Opções da obra'} icon="ellipsis" onPress={() => setMenu(true)} />}
    </View>
    {editorial ? <>
      <EditorialBanner uri={editorial.banner || heroCover} frame={editorial.banner ? editorial.bannerFrame : undefined} blur={!editorial.banner} wide={isTablet}>
        <EditorialImage uri={heroCover} size={isTablet ? 'hero-wide' : 'hero'} />
        <View style={s.fill}>
          <TitleLogo uri={editorial.logo || undefined} title={editorial.title ?? ''} maxHeight={isTablet ? 140 : 96}>
            <Text accessibilityRole="header" style={[libraryType.title, s.heroTitle, isTablet && s.heroTitleWide]}>{editorial.title}</Text>
          </TitleLogo>
          {!!editorial.author && <Text style={[libraryType.body, { color: libraryInk.white }]}>{editorial.author}</Text>}
          <Text style={[libraryType.caption, { color: libraryInk.softOnHero }]}>{group
            ? group.kind === 'series' ? `Série com ${members.length} edições no acervo` : `Volume com ${members.length} capítulos`
            : [work?.format.toUpperCase(), work?.offline ? 'Disponível offline' : work?.book ? 'Na nuvem' : 'Arquivo indisponível',
              work?.format !== 'epub' && work?.checkpoint.pageCount && work.checkpoint.pageCount + ' páginas',
              work?.category].filter(Boolean).join(' · ')}</Text>
          {[editorial.publisher, editorial.date || editorial.year].some(Boolean) && <Text style={[libraryType.caption, { color: libraryInk.softOnHero }]}>
            {[editorial.publisher, editorial.date || editorial.year].filter(Boolean).join(' · ')}
          </Text>}
        </View>
      </EditorialBanner>
      <View style={s.actions}>
        {primary && <LibraryButton label={primary.checkpoint.percent > 0 && primary.checkpoint.percent < 100 ? 'Continuar leitura' : 'Ler'} icon="book-open" variant="read" onPress={() => read(primary)} />}
        {progress !== undefined && <View style={s.progress}>
          <Text style={[libraryType.caption, { color: colors.secondary }]}>{progress}% lido</Text>
          <LibraryProgress value={progress} label="Progresso de leitura" />
        </View>}
      </View>
      {work && <View style={[s.panel, { backgroundColor: colors.surface }]}>
        {(collectionsFor ?? []).map((collection) => <ActionRow key={collection.id} icon={collection.kind === 'series' ? 'library-big' : 'layers'}
          label={collection.title} detail={collection.kind === 'series' ? 'Série desta obra' : 'Volume desta obra'} onPress={() => openGroup(collection)} />)}
        <ActionRow icon="plus" label="Colocar em um volume ou série" onPress={() => setMenu(true)} />
        <ActionRow icon="notebook-pen" label="Anotações, personagens e mapas" detail={notebookSummary(notebook.notebook)} onPress={() => setAnnotating(true)} />
        <ActionRow icon="pencil" label="Editar informações" onPress={() => setEdit(work.editorial)} />
        <ActionRow icon={work.offline ? 'smartphone' : 'download'} label={work.offline ? 'Gerenciar cópias' : 'Guardar para ler offline'}
          detail={work.offline ? 'Disponível neste aparelho' : 'Hoje esta obra precisa de internet'}
          onPress={() => router.navigate({ pathname: '/library', params: { offline, manage: work.key } })} />
      </View>}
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
    {kind === 'volumes' ? <MainMenu current="volumes" guest={guest}><VolumeDirectory cards={directoryCards} ready={!!data} failed={failed}
      onCreate={() => newGroup('volume')} onOpen={openGroup} onMenu={setSelectedMenu}
      onCloud={account ? () => router.push('/volumes') : undefined} /></MainMenu> :
    <FlatList key={numberColumns} numColumns={numberColumns} ListHeaderComponent={top}
      columnWrapperStyle={numberColumns > 1 ? { gap: cardGap } : undefined}
      contentContainerStyle={[s.page, { paddingHorizontal: contentPadding, maxWidth: maxContentWidth }]}
      data={members}
      keyExtractor={({ work }) => work}
      renderItem={({ item, index }) => {
        const entry = lookup.get(item.work);
        const progress = entry?.checkpoint.percent;
        return <Pressable accessibilityRole="button" disabled={!entry} onPress={() => entry && read(entry)}
          style={[s.item, { width: rowWidth, backgroundColor: grid ? colors.background : colors.surface }, grid && s.gridItem]}>
          {grid || entry?.cover || entry?.book?.cover_url ? <CoverArt uri={entry?.cover} book={entry?.book} grid={grid} /> : <BookIcon color={colors.accent} />}
          <View style={[s.fill, grid && s.gridCaption]}>
            <Text numberOfLines={2} style={[libraryType.label, { color: colors.text }]}>{entry?.title ?? 'Obra indisponível'}</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>{entry ? [item.issue ? '#' + item.issue : group?.kind === 'volume' ? String(index + 1) : '',
                entry.offline ? 'Offline' : entry.book ? 'Nuvem' : 'Indisponível', entry.checkpoint.percent === 100 ? 'Concluída' : progress ? `${progress}% lido` : 'Não iniciada']
                .filter(Boolean).join(' · ') : ''}</Text>
            {!!progress && <LibraryProgress value={progress} label="Progresso" />}
          </View>
        </Pressable>;
      }} />}
    {showMenu && <AppSheet title={actionCollection ? 'Opções da coleção' : 'Opções da obra'} visible onClose={closeMenu}>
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
              else editCollection({ ...volume, members: [...volume.members, { work: work.key }] }, 'works');
            }} />)}
          {collectionsFor?.filter(({ kind }) => kind === 'series').map((series) => <LibraryButton key={series.id}
            label={series.title} variant="quiet" onPress={() => { setMenu(false); openGroup(series); }} />)}
      </>}
      {actionCollection && <>
        <LibraryButton label={actionCollection.kind === 'series' ? 'Editar série' : 'Editar volume'} icon="pencil" variant="secondary"
          onPress={() => editCollection(actionCollection)} />
        <LibraryButton label="Personalizar" icon="image" variant="quiet" onPress={() => editCollection(actionCollection, 'art')} />
        <LibraryButton label={actionCollection.kind === 'series' ? 'Organizar edições' : 'Organizar capítulos'} icon="list-ordered"
          variant="quiet" onPress={() => editCollection(actionCollection, 'works')} />
        <LibraryButton label={actionCollection.kind === 'series' ? 'Desagrupar' : 'Excluir volume'} variant="danger"
          onPress={() => { closeMenu(); removeGroup(actionCollection); }} />
      </>}
    </AppSheet>}
    {annotating && work && <AppSheet title="Anotações da obra" visible onClose={() => setAnnotating(false)}>
      <NotebookPanel access={notebook} format={work.format} onOpen={(mark) => {
        setAnnotating(false);
        router.push({ pathname: '/reader/[id]', params: { ...readingTarget(work, guest), mark: mark.id } });
      }} />
    </AppSheet>}
    {!!form && <CollectionForm key={form.id} group={form} entries={entries} initialSection={formSection} close={() => setForm(undefined)} save={save} />}
    {!!edit && <WorkEditor initial={edit} local={work?.local} close={() => setEdit(undefined)} save={saveWork} />}
  </Screen>;
}

function notebookSummary({ marks, characters, maps }: Notebook) {
  const count = (items: unknown[], one: string, many: string) => items.length ? `${items.length} ${items.length === 1 ? one : many}` : '';
  return [count(marks, 'trecho', 'trechos'), count(characters, 'personagem', 'personagens'), count(maps, 'mapa', 'mapas')].filter(Boolean).join(' · ')
    || 'Guardados só neste aparelho';
}

function ActionRow({ icon, label, detail, onPress }: { icon: LibraryIcon; label: string; detail?: string; onPress: () => void }) {
  const { colors } = useLibraryTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail} onPress={onPress}
    android_ripple={{ color: colors.border }} style={({ pressed }) => [s.actionRow, pressed && { opacity: 0.75 }]}>
    <Lucide name={icon} size={20} color={colors.accent} accessible={false} />
    <View style={s.fill}>
      <Text numberOfLines={2} style={[libraryType.label, { color: colors.text }]}>{label}</Text>
      {!!detail && <Text style={[libraryType.caption, { color: colors.secondary }]}>{detail}</Text>}
    </View>
    <Lucide name="chevron-right" size={18} color={colors.muted} accessible={false} />
  </Pressable>;
}

const s = StyleSheet.create({
  panel: { borderRadius: 16, paddingVertical: 4, overflow: 'hidden' },
  actionRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 8 },
  page: { alignSelf: 'center', width: '100%', paddingTop: 12, paddingBottom: 32 },
  header: { alignItems: 'stretch', gap: 14, paddingBottom: 14 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  heroTitle: { color: libraryInk.white },
  heroTitleWide: { fontSize: 40, lineHeight: 46 },
  fill: { flex: 1, gap: 4, minWidth: 0 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14 },
  progress: { gap: 5, maxWidth: 260, minWidth: 110, flex: 1 },
  synopsis: { gap: 6, alignItems: 'flex-start', maxWidth: 740 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 60, borderRadius: 10, marginBottom: 8 },
  gridItem: { flexDirection: 'column', alignItems: 'stretch', padding: 0, gap: 5, marginBottom: 16 },
  gridCaption: { flex: 0, minHeight: 47 },
});
