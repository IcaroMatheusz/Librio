import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../../design/libraryTheme';
import { filterMarks, markFilters, markSwatches, putMap, putMark, removeFrom, textSupport, type BookMapImage, type Character, type MarkFilter, type TextMark } from '../../lib/notebook';
import { discardImage, pickImage } from '../../lib/notebookImages';
import { newLibraryId } from '../../lib/organization';
import type { NotebookAccess } from '../../lib/useNotebook';
import { FormField } from '../AccountForm';
import { AppSheet, useFeedback } from '../AppSheet';
import { MapViewer } from '../MapViewer';
import { SegmentControl } from '../SegmentControl';
import { Avatar, CharacterSheet, Hint, NoteSheet } from './NotebookForms';

export type NotebookTab = 'marks' | 'characters' | 'maps';
/** De onde um mapa pode sair durante a leitura. Cada função entrega uma cópia já guardada. */
export type MapSources = {
  page?: { title: string; load: () => Promise<string> };
  pictures?: { list: () => Promise<string[]>; load: (index: number) => Promise<string> };
};

/** Tudo o que o leitor guardou sobre uma obra. */
export function NotebookPanel({ access, format, initial = 'marks', since, sources, onOpen }: {
  access: NotebookAccess; format: string; initial?: NotebookTab; since?: string; sources?: MapSources; onOpen: (mark: TextMark) => void;
}) {
  const [tab, setTab] = useState(initial);
  const { marks, characters, maps } = access.notebook;
  const support = textSupport(format, true);
  const count = (label: string, items: unknown[]) => items.length ? `${label} (${items.length})` : label;
  return <>
    <SegmentControl<NotebookTab> label="Anotações" stretch value={tab} onChange={setTab} options={[
      { value: 'marks', label: count('Trechos', marks) }, { value: 'characters', label: count('Personagens', characters) },
      { value: 'maps', label: count('Mapas', maps) },
    ]} />
    {tab === 'marks' && <Marks access={access} help={support.explanation} selectable={support.selectable} onOpen={onOpen} />}
    {tab === 'characters' && <Characters access={access} since={since} underlined={support.selectable} />}
    {tab === 'maps' && <Maps access={access} sources={sources} />}
  </>;
}

const batch = 60;
function Marks({ access, help, selectable, onOpen }: { access: NotebookAccess; help: string; selectable: boolean; onOpen: (mark: TextMark) => void }) {
  const { colors } = useLibraryTheme();
  const notify = useFeedback();
  const [filter, setFilter] = useState<MarkFilter>('all');
  const [limit, setLimit] = useState(batch);
  const [editing, setEditing] = useState<TextMark>();
  const { marks } = access.notebook;
  if (!marks.length) return <Hint>{help}</Hint>;
  const shown = filterMarks(marks, filter);
  return <>
    <View accessibilityRole="radiogroup" accessibilityLabel="Mostrar" style={s.filters}>
      {markFilters.map(({ value, label }) => {
        const selected = value === filter;
        return <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => { setFilter(value); setLimit(batch); }}
          style={[s.filter, { borderColor: selected ? colors.accent : colors.controlBorder }, selected && { backgroundColor: colors.accentSoft }]}>
          <Text style={[libraryType.caption, { fontSize: 13, color: selected ? colors.accent : colors.secondary }]}>{label}</Text>
        </Pressable>;
      })}
    </View>
    {!shown.length && <Hint>Nada aqui por enquanto.</Hint>}
    {shown.slice(0, limit).map((mark) => <View key={mark.id} style={[s.mark, { borderBottomColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityHint="Abre a passagem no livro" disabled={!selectable} onPress={() => onOpen(mark)}
        style={({ pressed }) => [s.fill, pressed && s.pressed]}>
        <View style={s.where}>
          {!!mark.color && <View style={[s.dot, { backgroundColor: markSwatches[mark.color] }]} />}
          {mark.sentence && <Lucide name="bookmark-check" size={13} color={colors.muted} accessible={false} />}
          <Text numberOfLines={1} style={[libraryType.caption, s.fill, { color: colors.muted }]}>{mark.where}</Text>
        </View>
        <Text numberOfLines={5} style={[libraryType.body, { color: colors.secondary }]}>{mark.quote}</Text>
        {!!mark.note && <Text style={[libraryType.body, s.note, { color: colors.text }]}>{mark.note}</Text>}
      </Pressable>
      <LibraryIconButton icon="pencil" size={18} label={mark.note ? 'Editar nota' : 'Adicionar nota'} onPress={() => setEditing(mark)} />
      <LibraryIconButton icon="trash-2" size={18} label="Remover trecho" onPress={() => notify('Remover este trecho?',
        mark.note ? 'A nota também será apagada.' : undefined,
        { label: 'Remover', run: () => void access.change((notebook) => removeFrom(notebook, 'marks', mark.id)) })} />
    </View>)}
    {shown.length > limit && <LibraryButton label="Mostrar mais" variant="quiet" onPress={() => setLimit(limit + batch)} />}
    {editing && <NoteSheet quote={editing.quote} note={editing.note} onClose={() => setEditing(undefined)}
      onSave={(note) => access.change((notebook) => putMark(notebook, { ...editing, note }))} />}
  </>;
}

function Characters({ access, since, underlined }: { access: NotebookAccess; since?: string; underlined: boolean }) {
  const { colors } = useLibraryTheme();
  const [form, setForm] = useState<{ character?: Character }>();
  return <>
    <Hint>{underlined ? 'Os nomes registrados aparecem sublinhados no texto. Toque em um deles para lembrar quem é.'
      : 'Registre quem é quem para consultar durante a leitura.'}</Hint>
    <LibraryButton label="Novo personagem" icon="user-plus" variant="secondary" onPress={() => setForm({})} />
    {access.notebook.characters.map((character) => <Pressable key={character.id} accessibilityRole="button" accessibilityHint="Abre para editar"
      onPress={() => setForm({ character })} style={({ pressed }) => [s.person, { backgroundColor: colors.inset }, pressed && s.pressed]}>
      <Avatar name={character.name} uri={character.avatar} />
      <View style={s.fill}>
        <Text style={[libraryType.label, { color: colors.text }]}>{character.name}</Text>
        {!!character.aliases.length && <Text numberOfLines={1} style={[libraryType.caption, { color: colors.muted }]}>Também: {character.aliases.join(', ')}</Text>}
        {!!character.about && <Text numberOfLines={3} style={[libraryType.caption, s.about, { color: colors.secondary }]}>{character.about}</Text>}
      </View>
    </Pressable>)}
    {form && <CharacterSheet character={form.character} since={since} access={access} onClose={() => setForm(undefined)} />}
  </>;
}

function Maps({ access, sources }: { access: NotebookAccess; sources?: MapSources }) {
  const { colors } = useLibraryTheme();
  const notify = useFeedback();
  const [busy, setBusy] = useState(false);
  const [pictures, setPictures] = useState<string[]>();
  const [viewing, setViewing] = useState<BookMapImage>();
  const [renaming, setRenaming] = useState<BookMapImage>();
  const { maps } = access.notebook;
  const numbered = `Mapa ${maps.length + 1}`;

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await task(); }
    catch (error) { notify('Não foi possível guardar o mapa', error instanceof Error ? error.message : 'Tente de novo.'); }
    finally { setBusy(false); }
  }
  async function keep(image: string, title: string, from?: string) {
    const done = await access.change((notebook) => putMap(notebook, { id: newLibraryId(), title, image, from }));
    if (!done) discardImage(image);
    setPictures(undefined);
  }

  return <>
    <Hint>{sources ? 'Guarde o mapa do mundo, uma árvore genealógica ou qualquer página para consultar sem perder o ponto da leitura.'
      : 'Durante a leitura, também dá para guardar a página aberta ou uma imagem do livro.'}</Hint>
    <View style={s.sources}>
      {sources?.page && <LibraryButton label={`Guardar a ${sources.page.title.toLocaleLowerCase('pt-BR')}`} icon="file-image" variant="secondary" disabled={busy} style={s.source}
        onPress={() => void run(async () => keep(await sources.page!.load(), sources.page!.title, sources.page!.title))} />}
      {sources?.pictures && <LibraryButton label="Imagem do livro" icon="images" variant="secondary" disabled={busy} style={s.source}
        onPress={() => pictures ? setPictures(undefined) : void run(async () => setPictures(await sources.pictures!.list()))} />}
      <LibraryButton label="Imagem do aparelho" icon="image" variant="secondary" disabled={busy} style={s.source}
        onPress={() => void run(async () => { const image = await pickImage(); if (image) await keep(image.uri, image.name || numbered); })} />
    </View>
    {busy && <ActivityIndicator color={colors.accent} accessibilityLabel="Guardando" />}
    {pictures && !pictures.length && <Hint>Este livro não tem imagens grandes o bastante para usar como mapa.</Hint>}
    {!!pictures?.length && <View accessibilityLabel="Imagens do livro" style={s.grid}>
      {pictures.map((uri, index) => <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Usar a imagem ${index + 1}`} disabled={busy}
        onPress={() => void run(async () => keep(await sources!.pictures!.load(index), numbered, 'Imagem do livro'))}
        style={({ pressed }) => [s.picture, { backgroundColor: colors.inset, borderColor: colors.border }, pressed && s.pressed]}>
        <Image source={{ uri }} resizeMode="contain" style={StyleSheet.absoluteFill} />
      </Pressable>)}
    </View>}
    {maps.map((map) => <View key={map.id} style={[s.map, { backgroundColor: colors.inset }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${map.title}`} onPress={() => setViewing(map)} style={({ pressed }) => pressed && s.pressed}>
        <Image source={{ uri: map.image }} resizeMode="cover" style={s.mapImage} />
      </Pressable>
      <View style={s.mapRow}>
        <View style={s.fill}>
          <Text numberOfLines={1} style={[libraryType.label, { color: colors.text }]}>{map.title}</Text>
          {!!map.from && map.from !== map.title && <Text style={[libraryType.caption, { color: colors.muted }]}>{map.from}</Text>}
        </View>
        <LibraryIconButton icon="pencil" size={18} label="Renomear mapa" onPress={() => setRenaming(map)} />
        <LibraryIconButton icon="trash-2" size={18} label="Remover mapa" onPress={() => notify(`Remover ${map.title}?`, undefined, { label: 'Remover', run: () => {
          void access.change((notebook) => removeFrom(notebook, 'maps', map.id)).then((done) => { if (done) discardImage(map.image); });
        } })} />
      </View>
    </View>)}
    {viewing && <MapViewer map={viewing} onClose={() => setViewing(undefined)} />}
    {renaming && <RenameMap map={renaming} onClose={() => setRenaming(undefined)}
      onSave={(title) => access.change((notebook) => putMap(notebook, { ...renaming, title }))} />}
  </>;
}

function RenameMap({ map, onSave, onClose }: { map: BookMapImage; onSave: (title: string) => Promise<boolean>; onClose: () => void }) {
  const [title, setTitle] = useState(map.title);
  return <AppSheet title="Nome do mapa" visible onClose={onClose} footer={<LibraryButton label="Salvar" icon="check" disabled={!title.trim()}
    onPress={() => void onSave(title).then((done) => { if (done) onClose(); })} />}>
    <FormField label="Nome" value={title} maxLength={80} onChangeText={setTitle} />
  </AppSheet>;
}

const s = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 }, pressed: { opacity: 0.75 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filter: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, justifyContent: 'center' },
  mark: { flexDirection: 'row', alignItems: 'flex-start', paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  where: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  dot: { width: 10, height: 10, borderRadius: 5 }, note: { marginTop: 6, fontWeight: '600' },
  person: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: 14 }, about: { marginTop: 4, fontSize: 13, lineHeight: 18 },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, source: { flexGrow: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  picture: { width: '31%', flexGrow: 1, maxWidth: 180, aspectRatio: 1, borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  map: { borderRadius: 14, overflow: 'hidden' }, mapImage: { width: '100%', height: 150 },
  mapRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingVertical: 2 },
});
