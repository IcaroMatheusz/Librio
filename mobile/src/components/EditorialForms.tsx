import { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { LibraryButton, LibraryIconButton, libraryGradients, libraryInk, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { newLibraryId, type Collection, type Editorial, type Member } from '../lib/organization';
import { editorialSearch, type SeriesSuggestion } from '../lib/seriesSuggestions';
import { editionLookup, type EditorialEntry } from '../lib/editorialShelf';
import { AppSheet, useFeedback } from './AppSheet';
import { FormField } from './AccountForm';
import { SegmentControl } from './SegmentControl';
import { BibliographyPicker } from './BibliographyPicker';
import type { LocalBook } from '../lib/types';
import { BannerSearch } from './BannerSearch';
import { BookArtPicker } from './BookArtPicker';
import { BannerPreview } from './EditorialBanner';
import { LogoCutter } from './LogoCutter';
import { TitleLogo } from './TitleLogo';
import { logoFits, logoMinimum } from '../lib/logo';

const sections = [
  { value: 'info', label: 'Informações' }, { value: 'art', label: 'Aparência' }, { value: 'works', label: 'Obras' },
  { value: 'lookup', label: 'Buscar metadados' },
] as const;

export type CollectionSection = 'info' | 'art' | 'works';

export function CollectionForm({ group, entries, close, save, initialSection = 'info' }: {
  group: Collection; entries: EditorialEntry[]; close: () => void; save: (data: Collection) => Promise<unknown>;
  initialSection?: CollectionSection;
}) {
  const indexed = useMemo(() => editionLookup(entries), [entries]);
  const [draft, setDraft] = useState<Collection>(() => ({
    ...group, members: [...new Map(group.members.map((member) => {
      const work = indexed.get(member.work)?.key ?? member.work;
      return [work, { ...member, work }];
    })).values()],
  }));
  const [section, setSection] = useState<(typeof sections)[number]['value']>(initialSection);
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const { colors } = useLibraryTheme();
  const chosen = useMemo(() => new Set(draft.members.map(({ work }) => work)), [draft.members]);
  const artBook = draft.members.map(({ work }) => indexed.get(work)?.local).find((book) => book && !book.copyRemoved);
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

  return <AppSheet title={group.kind === 'series' ? 'Editar série' : 'Editar volume'} visible onClose={() => { if (!busy) close(); }}
    footer={<View style={s.section}>
      {!!feedback && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>{feedback}</Text>}
      <LibraryButton label="Salvar" icon="check" disabled={!draft.title.trim() || busy} onPress={() => void apply()} />
    </View>}>
    <SegmentControl label="Seções da edição" value={section} options={group.kind === 'series' ? sections : sections.slice(0, 3)} onChange={setSection} stretch />
    {section === 'info' && <MetadataFields data={draft} change={(fields) => setDraft({ ...draft, ...fields })} />}
    {section === 'art' && <ArtworkFields data={draft} local={artBook} change={(fields) => setDraft({ ...draft, ...fields })} />}
    {section === 'lookup' && <BibliographyPicker current={draft} apply={(found) => { setDraft({ ...draft, ...found }); setSection('info'); }} />}
    {section === 'works' && <>
      {draft.members.map(({ work, issue }, index) => {
        const entry = indexed.get(work);
        const title = entry?.title ?? 'Obra indisponível';
        return <View key={work} style={[s.editionRow, { borderColor: colors.border }]}>
          <View style={s.member}>
            <EditorialImage uri={entry?.cover} size="small" />
            <View style={s.fill}>
              <Text style={[libraryType.body, { color: colors.text }]}>{title}</Text>
              <Text style={[libraryType.caption, { color: colors.muted }]}>{index + 1} na ordem de leitura</Text>
            </View>
            <LibraryIconButton label={`Subir ${title}`} icon="arrow-up" disabled={index === 0} onPress={() => move(index, -1)} />
            <LibraryIconButton label={`Descer ${title}`} icon="arrow-down" disabled={index === draft.members.length - 1} onPress={() => move(index, 1)} />
            <LibraryIconButton label={`Desvincular ${title}`} icon="x" onPress={() => setDraft({ ...draft, members: draft.members.filter((member) => member.work !== work) })} />
          </View>
          {draft.kind === 'series' && <FormField label={`Número da edição de ${title}`} value={issue ?? ''} onChangeText={(issue) => {
            setDraft({ ...draft, members: draft.members.map((member) => member.work === work ? { work, issue } : member) });
          }} />}
        </View>;
      })}
      <FormField label="Buscar obras para adicionar" value={query} onChangeText={setQuery} />
      {available.slice(0, 16).map((entry) => <Pressable key={entry.key} accessibilityRole="button" accessibilityLabel={`Adicionar ${entry.title}`}
        style={[s.pick, { borderColor: colors.border }]} onPress={() => {
          setDraft({ ...draft, members: [...draft.members, { work: entry.key, issue: entry.editorial.issue }] });
        }}>
        <EditorialImage uri={entry.cover} size="small" />
        <View style={s.fill}>
          <Text numberOfLines={2} style={[libraryType.body, { color: colors.text }]}>{entry.title}</Text>
          {!!entry.detail && <Text numberOfLines={1} style={[libraryType.caption, { color: colors.secondary }]}>{entry.detail}</Text>}
        </View>
        <Lucide name="plus" size={18} color={colors.accent} />
      </Pressable>)}
      {available.length > 16 && <Text style={[libraryType.caption, { color: colors.secondary }]}>Refine a busca para encontrar outras obras.</Text>}
    </>}
  </AppSheet>;
}

export function WorkEditor({ initial, local, close, save }: {
  initial: Editorial; local?: LocalBook; close: () => void; save: (patch: Editorial) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState(initial);
  const [section, setSection] = useState<'info' | 'art' | 'lookup'>('info');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { colors } = useLibraryTheme();
  async function submit() {
    if (busy || !draft.title?.trim()) return;
    setBusy(true);
    try {
      const keys = Object.keys(draft) as (keyof Editorial)[];
      await save(Object.fromEntries(keys.filter((key) => draft[key] !== initial[key]).map((key) => [key, draft[key]])));
      close();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <AppSheet title="Editar metadados" visible onClose={() => { if (!busy) close(); }} footer={<View style={s.section}>
    {failed && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>Não foi possível salvar os metadados.</Text>}
    <LibraryButton label="Salvar" icon="check" disabled={busy || !draft.title?.trim()} onPress={() => void submit()} />
  </View>}>
    <SegmentControl label="Seções da edição" value={section} options={[sections[0], sections[1], sections[3]]} onChange={setSection} stretch />
    {section === 'info' && <>
      <MetadataFields data={draft} change={setDraft} />
      <FormField label="Categoria" value={draft.category ?? ''} maxLength={100} onChangeText={(category) => setDraft({ ...draft, category })} />
    </>}
    {section === 'art' && <ArtworkFields data={draft} local={local} change={setDraft} />}
    {section === 'lookup' && <BibliographyPicker current={draft} apply={(found) => { setDraft(found); setSection('info'); }} />}
  </AppSheet>;
}

function MetadataFields({ data, change }: { data: Editorial; change: (data: Editorial) => void }) {
  const fields = [['title', 'Título', 200], ['author', 'Autoria', 160], ['publisher', 'Editora', 160],
    ['date', 'Data de publicação', 10], ['description', 'Descrição', 4000]] as const;
  return <>{fields.map(([field, label, maxLength]) => <FormField key={field} label={label} maxLength={maxLength}
    multiline={field === 'description'} value={data[field] ?? (field === 'date' ? data.year : undefined) ?? ''}
    onChangeText={(value) => change(field === 'date' ? { ...data, date: value, year: value.match(/^\d{4}/)?.[0] ?? '' } : { ...data, [field]: value })} />)}</>;
}

function ArtworkFields({ data, local, change }: { data: Editorial; local?: LocalBook; change: (data: Editorial) => void }) {
  const notify = useFeedback();
  const [busy, setBusy] = useState(false);
  const [cutting, setCutting] = useState(false);
  const canCut = !!local && !local.copyRemoved || !!data.cover?.startsWith('file:');
  const [panel, setPanel] = useState<'art' | 'manga'>();
  const pickBanner = (banner: string) => { setPanel(undefined); change({ ...data, banner, bannerFrame: undefined }); };
  async function artwork(field: 'cover' | 'banner' | 'logo') {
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
      if (field === 'logo') {
        const size = await Image.getSize(asset.uri);
        if (!logoFits(size)) throw new Error(`Esta logo tem ${size.width} × ${size.height} px. Escolha uma com pelo menos ${logoMinimum.width} × ${logoMinimum.height} px.`);
      }
      const folder = new Directory(Paths.document, 'librio-editorial-art');
      folder.create({ intermediates: true, idempotent: true });
      const target = new File(folder, newLibraryId() + '.' + extension);
      await new File(asset.uri).copy(target);
      change(field === 'banner' ? { ...data, banner: target.uri, bannerFrame: undefined } : { ...data, [field]: target.uri });
    } catch (error) {
      notify('Imagem indisponível', error instanceof Error ? error.message : 'Tente selecionar outra imagem.');
    } finally { setBusy(false); }
  }
  return <>
    <EditorialImage uri={data.cover} size="hero" />
    {!!data.banner && <BannerPreview uri={data.banner} frame={data.bannerFrame} change={(bannerFrame) => change({ ...data, bannerFrame })} />}
    <View style={s.actions}>
      <LibraryButton label="Escolher capa" icon="image" variant="secondary" disabled={busy} onPress={() => void artwork('cover')} />
      <LibraryButton label="Escolher banner" icon="image" variant="secondary" disabled={busy} onPress={() => void artwork('banner')} />
      {local && !local.copyRemoved && <LibraryButton label="Usar arte da obra" icon="book-image" variant="secondary" disabled={busy} onPress={() => setPanel(panel === 'art' ? undefined : 'art')} />}
      <LibraryButton label="Buscar banner de mangá" icon="search" variant="secondary" disabled={busy} onPress={() => setPanel(panel === 'manga' ? undefined : 'manga')} />
      {data.cover && <LibraryButton label="Limpar capa" variant="quiet" onPress={() => change({ ...data, cover: '' })} />}
      {data.banner && <LibraryButton label="Limpar banner" variant="quiet" onPress={() => change({ ...data, banner: '', bannerFrame: undefined })} />}
    </View>
    {panel === 'art' && local && <BookArtPicker book={local} onPick={pickBanner} />}
    {panel === 'manga' && <BannerSearch title={data.series || data.title || ''} onPick={pickBanner} />}
    <View style={s.logo}>
      <TitleLogo uri={data.logo || undefined} title={data.title ?? ''} maxHeight={88}>
        <Text style={[libraryType.body, { color: libraryInk.softOnHero }]}>Sem logo. O título aparece escrito.</Text>
      </TitleLogo>
    </View>
    <View style={s.actions}>
      <LibraryButton label={data.logo ? 'Trocar logo' : 'Escolher logo'} icon="image" variant="secondary" disabled={busy} onPress={() => void artwork('logo')} />
      {canCut && <LibraryButton label="Recortar logo da capa" icon="crop" variant="secondary" disabled={busy} onPress={() => setCutting(true)} />}
      {data.logo && <LibraryButton label="Limpar logo" variant="quiet" onPress={() => change({ ...data, logo: '' })} />}
    </View>
    {cutting && <LogoCutter book={local} cover={data.cover} onClose={() => setCutting(false)} onCut={(logo) => { setCutting(false); change({ ...data, logo }); }} />}
  </>;
}

export function SuggestionReview({ suggestions, entries, imported, close, save }: {
  suggestions: SeriesSuggestion[]; entries: EditorialEntry[]; close: () => void;
  imported?: ReadonlySet<string>;
  save: (drafts: SeriesSuggestion[], category: string, enriched: Record<string, Editorial>) => Promise<void>;
}) {
  const [drafts, setDrafts] = useState(suggestions);
  const [moving, setMoving] = useState<Member>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const [enriching, setEnriching] = useState<EditorialEntry>();
  const [overrides, setOverrides] = useState<Record<string, Editorial>>({});
  const { colors } = useLibraryTheme();
  const lookup = new Map(entries.map((entry) => [entry.key, entry]));
  function change(index: number, group: SeriesSuggestion) { setDrafts((current) => current.map((entry, at) => at === index ? group : entry)); }
  async function confirm(grouped: boolean) {
    setBusy(true);
    try { await save(grouped ? drafts.filter((group) => group.title.trim() && group.members.length >= (group.id ? 1 : 2)) : [], category.trim(), overrides); close(); }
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
    {imported && !browsing && <LibraryButton label="Buscar metadados de uma obra" icon="search" variant="quiet" onPress={() => setBrowsing(true)} />}
    {browsing && !enriching && entries.filter((entry) => imported?.has(entry.key)).slice(0, 16).map((entry) =>
      <Pressable key={entry.key} accessibilityRole="button" accessibilityLabel={entry.title} onPress={() => setEnriching(entry)}
        style={[s.pick, { borderColor: colors.border }]}>
        <EditorialImage uri={entry.cover} size="small" />
        <Text numberOfLines={2} style={[s.fill, libraryType.body, { color: colors.text }]}>{entry.title}</Text>
        <Lucide name="search" size={18} color={colors.accent} />
      </Pressable>)}
    {enriching && <BibliographyPicker current={{ ...enriching.editorial, ...overrides[enriching.key] }} apply={(found) => {
      const changes = Object.fromEntries(Object.entries(found).filter(([key, value]) => value !== enriching.editorial[key as keyof Editorial]));
      setOverrides({ ...overrides, [enriching.key]: changes }); setEnriching(undefined); setBrowsing(false);
    }} />}
    {browsing && <LibraryButton label="Voltar à revisão" variant="quiet" onPress={() => { setEnriching(undefined); setBrowsing(false); }} />}
    {!!Object.keys(overrides).length && <Text style={[libraryType.caption, { color: colors.secondary }]}>
      {Object.keys(overrides).length} {Object.keys(overrides).length === 1 ? 'obra com dados selecionados' : 'obras com dados selecionados'}
    </Text>}
    {error && <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>Não foi possível salvar as séries.</Text>}
    <LibraryButton label="Confirmar organização" icon="check" disabled={busy} onPress={() => void confirm(true)} />
    {!!suggestions.length && <LibraryButton label="Manter obras independentes" variant="quiet" disabled={busy} onPress={() => void confirm(false)} />}
  </AppSheet>;
}

export function EditorialImage({ uri, banner = false, size = 'row' }: {
  uri?: string; banner?: boolean; size?: 'small' | 'row' | 'hero' | 'hero-wide' | 'grid';
}) {
  const [failed, setFailed] = useState<string>();
  const frame = [s.cover, size === 'small' && s.small, size === 'hero' && s.heroCover, size === 'hero-wide' && s.heroWideCover,
    size === 'grid' && s.gridCover, banner && s.banner];
  return <View style={frame}>
    {uri && failed !== uri ? <Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} onError={() => setFailed(uri)} /> :
      <Lucide name="book-open" color={libraryInk.yellow} size={size === 'small' ? 14 : 25} />}
  </View>;
}

const s = StyleSheet.create({
  logo: { minHeight: 112, justifyContent: 'center', padding: 16, borderRadius: 14, backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.hero },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  section: { gap: 7 },
  member: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, minHeight: 46, alignItems: 'center' },
  fill: { flex: 1, minWidth: 100 },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth },
  editionRow: { gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
  cover: { width: 52, aspectRatio: 2 / 3, borderRadius: 5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.cover },
  small: { width: 33 },
  heroCover: { width: 104, borderRadius: 8 },
  heroWideCover: { width: 136, borderRadius: 8 },
  gridCover: { width: '100%' },
  banner: { width: '100%', height: 160, borderRadius: 12 },
});
