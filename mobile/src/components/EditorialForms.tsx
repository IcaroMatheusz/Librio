import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { newLibraryId, type Collection, type Editorial, type Member } from '../lib/organization';
import { editorialSearch, type SeriesSuggestion } from '../lib/seriesSuggestions';
import { editionLookup, type EditorialEntry } from '../lib/editorialShelf';
import { AppSheet, useFeedback } from './AppSheet';
import { FormField } from './AccountForm';

export function CollectionForm({ group, entries, close, save, selected }: {
  group: Collection; entries: EditorialEntry[]; close: () => void; save: (data: Collection) => Promise<unknown>; selected?: readonly string[];
}) {
  const indexed = useMemo(() => editionLookup(entries), [entries]);
  const [draft, setDraft] = useState<Collection>(() => ({
    ...group, members: (selected ? selected.map((work): Member => ({ work })) : group.members)
      .map((member) => ({ ...member, work: indexed.get(member.work)?.key ?? member.work })),
  }));
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const { colors } = useLibraryTheme();
  const chosen = useMemo(() => new Set(draft.members.map(({ work }) => work)), [draft.members]);
  const term = editorialSearch(query);
  const available = entries.filter((entry) => !chosen.has(entry.key) && editorialSearch(entry.title + ' ' + (entry.detail ?? '')).includes(term));
  function move(index: number, delta: -1 | 1) {
    const members = [...draft.members];
    [members[index], members[index + delta]] = [members[index + delta], members[index]];
    setDraft({ ...draft, members });
  }
  async function apply() {
    if (busy || !draft.title.trim()) return;
    setBusy(true);
    try { await save({ ...draft, title: draft.title.trim() }); close(); }
    catch { setFeedback('Não foi possível salvar. Tente novamente.'); }
    finally { setBusy(false); }
  }

  return <AppSheet title={group.kind === 'series' ? 'Organizar série' : 'Editar volume'} visible onClose={() => { if (!busy) close(); }}>
    <MetadataFields data={draft} change={(fields) => setDraft({ ...draft, ...fields })} />
    {draft.members.map(({ work, issue }, index) => {
      const title = indexed.get(work)?.title ?? 'Obra indisponível';
      return <View key={work} style={[s.member, { borderColor: colors.border }]}>
        <Text style={[s.fill, libraryType.body, { color: colors.text }]}>{index + 1}. {title}</Text>
        {draft.kind === 'series' && <View style={s.issue}><FormField label="Edição" value={issue ?? ''} onChangeText={(issue) => {
          setDraft({ ...draft, members: draft.members.map((member) => member.work === work ? { work, issue } : member) });
        }} /></View>}
        <LibraryIconButton label={`Subir ${title}`} icon="arrow-up" disabled={index === 0} onPress={() => move(index, -1)} />
        <LibraryIconButton label={`Descer ${title}`} icon="arrow-down" disabled={index === draft.members.length - 1} onPress={() => move(index, 1)} />
        <LibraryIconButton label={`Desvincular ${title}`} icon="x" onPress={() => setDraft({ ...draft, members: draft.members.filter((member) => member.work !== work) })} />
      </View>;
    })}
    <FormField label="Buscar obras para adicionar" value={query} onChangeText={setQuery} />
    {available.slice(0, 25).map((entry) => <LibraryButton key={entry.key} label={entry.title} icon="plus" variant="secondary"
      onPress={() => setDraft({ ...draft, members: [...draft.members, { work: entry.key, issue: entry.editorial.issue }] })} />)}
    {available.length > 25 && <Text style={[libraryType.caption, { color: colors.secondary }]}>Refine a busca para encontrar outras obras.</Text>}
    {!!feedback && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>{feedback}</Text>}
    <LibraryButton label="Salvar" icon="check" disabled={!draft.title.trim() || busy} onPress={() => void apply()} />
  </AppSheet>;
}

export function MetadataFields({ data, change }: { data: Editorial; change: (data: Editorial) => void }) {
  const notify = useFeedback();
  const [busy, setBusy] = useState(false);
  const fields = [
    ['title', 'Título'], ['author', 'Autoria'], ['publisher', 'Editora'], ['year', 'Ano'], ['description', 'Descrição'],
  ] as const;
  async function artwork(field: 'cover' | 'banner') {
    if (busy) return;
    setBusy(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const extension = asset.name.split('.').pop()?.toLowerCase();
      if (!extension || !/^(png|jpe?g|webp|gif|avif)$/.test(extension) || (asset.size ?? 0) > 12 * 1024 * 1024) {
        throw new Error('Selecione uma imagem compatível de até 12 MB.');
      }
      const folder = new Directory(Paths.document, 'librio-editorial-art');
      folder.create({ intermediates: true, idempotent: true });
      const target = new File(folder, newLibraryId() + '.' + extension);
      await new File(asset.uri).copy(target);
      change({ ...data, [field]: target.uri });
    } catch (error) {
      notify('Imagem indisponível', error instanceof Error ? error.message : 'Tente selecionar outra imagem.');
    } finally { setBusy(false); }
  }
  return <>
    {fields.map(([field, label]) => <FormField key={field} label={label} value={data[field] ?? ''}
      onChangeText={(text) => change({ ...data, [field]: text })} />)}
    <View style={s.actions}>
      <LibraryButton label="Escolher capa" icon="image" variant="secondary" disabled={busy} onPress={() => void artwork('cover')} />
      <LibraryButton label="Escolher banner" icon="image" variant="secondary" disabled={busy} onPress={() => void artwork('banner')} />
      {data.cover && <LibraryButton label="Limpar capa" variant="quiet" onPress={() => change({ ...data, cover: '' })} />}
      {data.banner && <LibraryButton label="Limpar banner" variant="quiet" onPress={() => change({ ...data, banner: '' })} />}
    </View>
  </>;
}

export function SuggestionReview({ suggestions, entries, imported, close, save }: {
  suggestions: SeriesSuggestion[]; entries: EditorialEntry[]; close: () => void;
  imported?: ReadonlySet<string>;
  save: (drafts: SeriesSuggestion[], category: string) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState(suggestions);
  const [moving, setMoving] = useState<Member>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState('');
  const { colors } = useLibraryTheme();
  const lookup = new Map(entries.map((entry) => [entry.key, entry]));
  function change(index: number, group: SeriesSuggestion) { setDrafts((current) => current.map((entry, at) => at === index ? group : entry)); }
  async function confirm(grouped: boolean) {
    setBusy(true);
    try { await save(grouped ? drafts.filter((group) => group.title.trim() && group.members.length >= (group.id ? 1 : 2)) : [], category.trim()); close(); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  const assigned = new Set(drafts.flatMap(({ members }) => members.map(({ work }) => work)));
  const standalone = [...new Set([...(imported ?? []), ...suggestions.flatMap(({ members }) => members.map(({ work }) => work))])]
    .filter((id) => !assigned.has(id));

  return <AppSheet title={imported ? 'Revisar importação' : 'Revisar séries sugeridas'} visible onClose={() => { if (!busy) close(); }}>
    {!!suggestions.length && <Text style={[libraryType.body, { color: colors.secondary }]}>Confirme as edições que devem aparecer juntas na estante.</Text>}
    {drafts.map((group, index) => <View key={group.signature} style={s.section}>
      <FormField label={group.id ? 'Série existente' : 'Nome da série'} value={group.title}
        onChangeText={(title) => change(index, { ...group, title })} />
      <Text style={[libraryType.caption, { color: colors.secondary }]}>{group.source === 'metadata' ? 'Série identificada nos metadados'
        : group.source === 'folder' ? 'Pasta e numeração dos arquivos' : 'Nome e numeração dos arquivos'}</Text>
      {group.members.map((member, order) => {
        const title = lookup.get(member.work)?.title ?? member.work;
        return <View key={member.work} style={s.member}>
          <Pressable style={s.fill} accessibilityRole="checkbox" accessibilityState={{ checked: true }} accessibilityLabel={title}
            onPress={() => {
              setMoving(member);
              change(index, { ...group, members: group.members.filter(({ work }) => work !== member.work) });
            }}>
            <Text style={[libraryType.body, { color: colors.text }]}>#{member.issue} · {title}</Text>
          </Pressable>
          <LibraryIconButton label={`Subir ${title}`} icon="arrow-up" disabled={!order} onPress={() => {
            const members = [...group.members];
            [members[order - 1], members[order]] = [members[order], members[order - 1]];
            change(index, { ...group, members });
          }} />
          <LibraryIconButton label={`Remover ${title} da sugestão`} icon="x" onPress={() => {
            setMoving(member);
            change(index, { ...group, members: group.members.filter(({ work }) => work !== member.work) });
          }} />
        </View>;
      })}
      {moving && <LibraryButton label={`Adicionar ${lookup.get(moving.work)?.title ?? 'edição'} aqui`} icon="plus" variant="quiet"
        onPress={() => { change(index, { ...group, members: [...group.members, moving] }); setMoving(undefined); }} />}
    </View>)}
    {!!standalone.length && <View style={s.section}>
      <Text style={[libraryType.label, { color: colors.text }]}>Obras independentes</Text>
      {standalone.slice(0, 24).map((id) => <Text key={id} style={[libraryType.body, { color: colors.secondary }]}>{lookup.get(id)?.title}</Text>)}
      {standalone.length > 24 && <Text style={[libraryType.caption, { color: colors.secondary }]}>{standalone.length - 24} outras obras na estante</Text>}
    </View>}
    {imported && <FormField label="Categoria para os arquivos importados (opcional)" maxLength={100} value={category} onChangeText={setCategory} />}
    {error && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>Não foi possível salvar as séries.</Text>}
    <LibraryButton label="Confirmar organização" icon="check" disabled={busy} onPress={() => void confirm(true)} />
    {!!suggestions.length && <LibraryButton label="Manter obras independentes" variant="quiet" disabled={busy} onPress={() => void confirm(false)} />}
  </AppSheet>;
}

export function EditorialImage({ uri, banner = false }: { uri?: string; banner?: boolean }) {
  const { colors } = useLibraryTheme();
  return uri ? <Image source={{ uri }} resizeMode="cover" style={banner ? s.banner : s.cover} /> :
    <View style={[s.cover, { backgroundColor: colors.accentSoft }]} />;
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  section: { gap: 7 },
  member: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, minHeight: 46, alignItems: 'center' },
  fill: { flex: 1, minWidth: 100 },
  issue: { width: 90 },
  cover: { width: 52, aspectRatio: 2 / 3, borderRadius: 5 },
  banner: { width: '100%', height: 160, borderRadius: 12 },
});
