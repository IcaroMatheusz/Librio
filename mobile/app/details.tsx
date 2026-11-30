import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BookIcon, Screen, useResponsiveLayout } from '../src/components/atoms';
import { AppSheet, useFeedback } from '../src/components/AppSheet';
import { FormField } from '../src/components/AccountForm';
import { CollectionForm, EditorialImage, MetadataFields } from '../src/components/EditorialForms';
import { LibraryButton, LibraryProgress, libraryType, useLibraryTheme } from '../src/design/libraryTheme';
import { readVolumeCatalog } from '../src/lib/cloudShelf';
import { editionLookup, loadEditorialShelf, readingTarget, type EditorialEntry } from '../src/lib/editorialShelf';
import { getBookCoverUrl } from '../src/lib/library';
import { aggregateProgress, changeOrganization, emptyOrganization, newLibraryId, saveCollection, type Collection, type Editorial, type ReadingContext } from '../src/lib/organization';
import { getShelfUserId } from '../src/lib/supabase';
import type { Book } from '../src/lib/types';

function CoverArt({ uri, book }: { uri?: string; book?: Book }) {
  const [remote, setRemote] = useState<{ id: string; uri: string }>();
  useEffect(() => {
    if (uri || !book?.cover_url) return;
    let active = true;
    void getBookCoverUrl(book).then((artwork) => {
      if (active && artwork) setRemote({ id: book.id, uri: artwork });
    }).catch(() => {});
    return () => { active = false; };
  }, [book, uri]);
  return <EditorialImage uri={uri || (book?.id === remote?.id ? remote?.uri : undefined)} />;
}

export default function Details() {
  const { kind, id, offline, selected } = useLocalSearchParams<{ kind?: string; id?: string; offline?: string; selected?: string }>();
  const guest = offline === '1';
  const { colors } = useLibraryTheme();
  const { contentPadding, maxContentWidth, isTablet } = useResponsiveLayout();
  const notify = useFeedback();
  const [account, setAccount] = useState<string>();
  const [data, setData] = useState<{ organization: typeof emptyOrganization; entries: EditorialEntry[]; legacy: Collection[] }>();
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<Collection>();
  const [edit, setEdit] = useState<Editorial>();
  const [grid, setGrid] = useState(false);
  const [saving, setSaving] = useState(false);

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
  const members = group?.members ?? [];
  const available = members.flatMap(({ work }) => lookup.get(work) ? [lookup.get(work)!] : []);
  const mostRecent = [...available].filter(({ checkpoint }) => checkpoint.percent < 100 && checkpoint.lastReadAt)
    .sort((a, b) => (b.checkpoint.lastReadAt ?? 0) - (a.checkpoint.lastReadAt ?? 0))[0];
  const next = mostRecent ?? available.find(({ checkpoint }) => checkpoint.percent < 100) ?? available[0];
  const primary = work ?? next;
  const editorial = work?.editorial ?? group;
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
  async function saveWork() {
    if (!work || !edit || saving) return;
    setSaving(true);
    try {
      const organization = await changeOrganization(account, (draft) => { draft.edits[work.key] = edit; });
      const shelf = await loadEditorialShelf(account);
      setData((previous) => previous && { ...previous, ...shelf, organization });
      setEdit(undefined);
    } catch { notify('Não foi possível salvar os metadados', 'Tente novamente.'); }
    finally { setSaving(false); }
  }
  function removeGroup(group: Collection) {
    notify(group.kind === 'series' ? 'Desagrupar série?' : 'Excluir volume?',
      'As obras e o progresso continuam na biblioteca.', { label: 'Confirmar', run: () => {
        void changeOrganization(account, (draft) => { draft.groups = draft.groups.filter(({ id }) => id !== group.id); })
          .then(back).catch(() => notify('Não foi possível remover o agrupamento'));
      } });
  }

  const top = <View style={s.header}>
    <LibraryButton label="Voltar" icon="arrow-left" variant="quiet" onPress={back} />
    {kind === 'volumes' ? <>
      <Text accessibilityRole="header" style={[libraryType.title, { color: colors.text }]}>Meus volumes</Text>
      <View style={s.actions}>
        {data && <LibraryButton label="Criar volume" icon="plus" onPress={() => newGroup('volume')} />}
        {account && <LibraryButton label="Gerenciar volumes na nuvem" icon="cloud" variant="secondary" onPress={() => router.push('/volumes')} />}
      </View>
      {!list.length && data && <Text style={[libraryType.body, { color: colors.secondary }]}>Escolha obras do seu acervo e defina a ordem de leitura.</Text>}
    </> : editorial ? <>
      {editorial.banner && <EditorialImage banner uri={editorial.banner} />}
      <View style={[s.hero, { backgroundColor: colors.surface }]}>
        <CoverArt uri={editorial.cover || work?.cover || available[0]?.cover} book={work?.book ?? available[0]?.book} />
        <View style={s.fill}>
          <Text accessibilityRole="header" style={[libraryType.title, { color: colors.text }]}>{editorial.title}</Text>
          {!!editorial.author && <Text style={[libraryType.body, { color: colors.text }]}>{editorial.author}</Text>}
          <Text style={[libraryType.caption, { color: colors.secondary }]}>{group
            ? `${members.length} ${group.kind === 'series' ? 'edições no acervo' : 'capítulos'}`
            : [work?.format.toUpperCase(), work?.offline ? 'Disponível offline' : 'Na nuvem',
              work?.format !== 'epub' && work?.checkpoint.pageCount && work.checkpoint.pageCount + ' páginas',
              work?.category].filter(Boolean).join(' · ')}</Text>
          {[editorial.publisher, editorial.year].some(Boolean) && <Text style={[libraryType.caption, { color: colors.secondary }]}>
            {[editorial.publisher, editorial.year].filter(Boolean).join(' · ')}
          </Text>}
        </View>
      </View>
      {!!editorial.description && <Text style={[libraryType.body, { color: colors.text }]}>{editorial.description}</Text>}
      {progress !== undefined && <View style={s.progress}>
        <Text style={[libraryType.caption, { color: colors.secondary }]}>{progress}% lido</Text>
        <LibraryProgress value={progress} label="Progresso de leitura" />
      </View>}
      <View style={s.actions}>
        {primary && <LibraryButton label={primary.checkpoint.percent > 0 && primary.checkpoint.percent < 100 ? 'Continuar leitura' : 'Ler'} icon="book-open" onPress={() => read(primary)} />}
        {work && <>
          <LibraryButton label="Editar metadados" icon="pencil" variant="secondary" onPress={() => setEdit(work.editorial)} />
          <LibraryButton label="Gerenciar obra e cópias" icon="ellipsis" variant="quiet"
            onPress={() => router.navigate({ pathname: '/library', params: { offline, manage: work.key } })} />
          <LibraryButton label="Criar série com esta obra" variant="quiet" onPress={() => newGroup('series')} />
          <LibraryButton label="Adicionar a volume" variant="quiet" onPress={() => setForm({ id: newLibraryId(), kind: 'volume', title: '', members: [{ work: work.key }] })} />
          {allGroups.filter(({ kind }) => kind === 'volume').map((volume) => <LibraryButton key={volume.id}
            label={(collectionsFor?.includes(volume) ? 'Abrir ' : 'Adicionar a ') + volume.title} variant="quiet" onPress={() => {
              if (collectionsFor?.includes(volume)) openGroup(volume);
              else setForm({ ...volume, members: [...volume.members, { work: work.key }] });
            }} />)}
          {collectionsFor?.filter(({ kind }) => kind === 'series').map((series) => <LibraryButton key={series.id}
            label={series.title} variant="quiet" onPress={() => openGroup(series)} />)}
        </>}
        {group && <>
          <LibraryButton label={group.kind === 'series' ? 'Editar série' : 'Editar volume'} icon="pencil" variant="secondary" onPress={() => setForm(group)} />
          {!group.id.startsWith('remote-volume:') && <LibraryButton label={group.kind === 'series' ? 'Desagrupar' : 'Excluir volume'} variant="quiet" onPress={() => removeGroup(group)} />}
          <LibraryButton label={grid ? 'Exibir lista' : 'Exibir miniaturas'} variant="quiet" onPress={() => setGrid(!grid)} />
        </>}
      </View>
    </> : <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.secondary }]}>{failed || data ? 'Conteúdo indisponível.' : 'Carregando…'}</Text>}
  </View>;

  const rowWidth = grid ? ((isTablet ? 100 / 3 : 50) - 2) + '%' : '100%';
  const numberColumns = grid ? isTablet ? 3 : 2 : 1;
  return <Screen>
    <FlatList key={numberColumns} numColumns={numberColumns} ListHeaderComponent={top}
      contentContainerStyle={[s.page, { paddingHorizontal: contentPadding, maxWidth: maxContentWidth }]}
      data={kind === 'volumes' ? list.map((entry) => ({ work: entry.id, issue: undefined })) : members}
      keyExtractor={({ work }) => work}
      renderItem={({ item, index }) => {
        const entry = lookup.get(item.work) as EditorialEntry | undefined;
        const collection = kind === 'volumes' ? list[index] : undefined;
        const featured = entry ?? (collection && lookup.get(collection.members[0]?.work));
        const art = collection?.cover || featured?.cover;
        const progress = collection ? aggregateProgress(collection.members.flatMap(({ work }) => {
          const item = lookup.get(work);
          return item ? [item.checkpoint.percent] : [];
        })) : entry?.checkpoint.percent;
        return <Pressable accessibilityRole="button" disabled={!entry && !collection}
          onPress={() => collection ? openGroup(collection) : entry && read(entry)}
          style={[s.item, { backgroundColor: colors.surface, width: rowWidth as `${number}%` }, grid && s.gridItem]}>
          {art || featured?.book?.cover_url ? <CoverArt uri={art} book={featured?.book} /> : <BookIcon color={colors.accent} />}
          <View style={s.fill}>
            <Text numberOfLines={2} style={[libraryType.label, { color: colors.text }]}>{collection?.title ?? entry?.title ?? 'Obra indisponível'}</Text>
            <Text style={[libraryType.caption, { color: colors.secondary }]}>{collection ? `${collection.members.length} capítulos`
              : entry ? [item.issue ? '#' + item.issue : group?.kind === 'volume' ? String(index + 1) : '',
                entry.offline ? 'Offline' : 'Nuvem', entry.checkpoint.percent === 100 ? 'Concluída' : progress ? `${progress}% lido` : 'Não iniciada']
                .filter(Boolean).join(' · ') : ''}</Text>
            {!!progress && <LibraryProgress value={progress} label="Progresso" />}
          </View>
        </Pressable>;
      }} />
    {!!form && <CollectionForm key={form.id} group={form} entries={entries} close={() => setForm(undefined)} save={save} />}
    {!!edit && <AppSheet title="Editar metadados" visible onClose={() => { if (!saving) setEdit(undefined); }}>
      <MetadataFields data={edit} change={setEdit} />
      <FormField label="Categoria" value={edit.category ?? ''} maxLength={100}
        onChangeText={(category) => setEdit({ ...edit, category })} />
      <LibraryButton label="Salvar" icon="check" disabled={saving} onPress={() => void saveWork()} />
    </AppSheet>}
  </Screen>;
}

const s = StyleSheet.create({
  page: { alignSelf: 'center', width: '100%', paddingTop: 12, paddingBottom: 32 },
  header: { alignItems: 'stretch', gap: 14, paddingBottom: 14 },
  hero: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14, borderRadius: 12 },
  fill: { flex: 1, gap: 4, minWidth: 0 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  progress: { gap: 5, maxWidth: 420 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, minHeight: 60, borderRadius: 10, marginBottom: 8 },
  gridItem: { flexDirection: 'column', alignItems: 'stretch', marginRight: '2%' },
});
