import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../../design/libraryTheme';
import { isPlace, markColorLabels, markColors, markSwatches, maxPassageWords, putMark, removeFrom, samePlace, type TextMark, type TextPlace } from '../../lib/notebook';
import { keepImage, keepImageData } from '../../lib/notebookImages';
import { newLibraryId } from '../../lib/organization';
import { bareWord } from '../../lib/textTools';
import { useNotebook } from '../../lib/useNotebook';
import { AppSheet, useFeedback } from '../AppSheet';
import type { LoadPage } from '../PageThumb';
import { DefinitionSheet } from './DefinitionSheet';
import { Avatar, CharacterSheet, NoteSheet } from './NotebookForms';
import { NotebookPanel, type MapSources, type NotebookTab } from './NotebookPanel';

type Passage = { place: TextPlace; quote: string; where: string };
type Selection = { passage: Passage; whole: Passage };
type Open =
  | { kind: 'definition'; passage: Passage }
  | { kind: 'note'; passage: Passage; note?: string }
  | { kind: 'mark'; id: string }
  | { kind: 'person'; id: string }
  | { kind: 'character'; id?: string; name?: string; since?: string }
  | { kind: 'notebook'; tab: NotebookTab };
type Pending = { type: string; resolve: (value: unknown) => void; reject: (error: Error) => void };

function parsePassage(value: unknown): Passage | undefined {
  const passage = value as Partial<Passage> | undefined;
  return isPlace(passage?.place) && typeof passage.quote === 'string' && passage.quote
    ? { place: passage.place, quote: passage.quote, where: typeof passage.where === 'string' ? passage.where.slice(0, 80) : '' } : undefined;
}

/** Definir, grifar, anotar, personagens e mapas dentro do leitor do celular. */
export function useReadingNotes({ account, work, format, ready, run, page, loadPage, bottom, onJump }: {
  account?: string; work?: string; format?: string; ready: boolean;
  /** Executa um comando na página do EPUB. */
  run: (script: string) => void;
  page: number; loadPage?: LoadPage; bottom: number;
  /** Chamado antes de saltar para uma passagem. */
  onJump: () => void;
}) {
  const { colors } = useLibraryTheme();
  const notify = useFeedback();
  const access = useNotebook(account, work);
  const { notebook, loaded, change } = access;
  const { marks, characters } = notebook;
  const [selection, setSelection] = useState<Selection>();
  const [open, setOpen] = useState<Open>();
  const pending = useRef<Pending | null>(null);
  const text = format === 'epub' && !!work;

  const call = useCallback((script: string) => run(`window.LibrioNotes?.${script};true;`), [run]);
  useEffect(() => {
    if (text && ready && loaded) call(`show?.(${JSON.stringify(marks)},${JSON.stringify(characters.map(({ id, name, aliases }) => ({ id, name, aliases })))})`);
  }, [call, characters, loaded, marks, ready, text]);
  useEffect(() => () => pending.current?.reject(new Error('A leitura foi fechada.')), []);

  /** Pede algo à página do livro, que responde por mensagem. */
  function ask<T>(script: string, type: string) {
    pending.current?.reject(new Error('Pedido substituído.'));
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { pending.current = null; reject(new Error('O livro demorou a responder. Tente de novo.')); }, 20_000);
      pending.current = { type, resolve: (value) => { clearTimeout(timer); resolve(value as T); }, reject: (error) => { clearTimeout(timer); reject(error); } };
      call(script);
    });
  }
  function onMessage(message: { type?: string } & Record<string, unknown>) {
    if (!text) return false;
    if (pending.current && message.type === pending.current.type) {
      const { resolve } = pending.current;
      pending.current = null;
      resolve(message.type === 'pictures' ? (Array.isArray(message.pictures) ? message.pictures.filter((item) => typeof item === 'string') : []) : message.data);
      return true;
    }
    if (message.type === 'selection') {
      const passage = parsePassage(message.passage);
      setSelection(passage && { passage, whole: parsePassage(message.whole) ?? passage });
      return true;
    }
    if (message.type === 'note-hit') {
      if (message.kind === 'mark' && marks.some(({ id }) => id === message.id)) setOpen({ kind: 'mark', id: String(message.id) });
      if (message.kind === 'character' && characters.some(({ id }) => id === message.id)) setOpen({ kind: 'person', id: String(message.id) });
      return true;
    }
    return false;
  }

  const go = useCallback((mark: Pick<TextMark, 'place' | 'quote'>) => {
    onJump();
    call(`go?.(${JSON.stringify({ place: mark.place, quote: mark.quote })})`);
  }, [call, onJump]);
  const close = () => setOpen(undefined);
  const finish = () => { setSelection(undefined); call('clear?.()'); };
  const markAt = (passage: Pick<Passage, 'place'>) => marks.find(({ place }) => samePlace(place, passage.place));
  const keep = (passage: Pick<Passage, 'place' | 'quote'> & { where?: string }, fields: Partial<TextMark>) => change((current) =>
    putMark(current, { id: newLibraryId(), place: passage.place, quote: passage.quote, where: passage.where, ...fields }));

  const chooseColor = (mark: TextMark | undefined, passage: Pick<Passage, 'place' | 'quote'> & { where?: string }, done: () => void) =>
    <View accessibilityLabel="Grifar" style={s.colors}>
      {markColors.map((color) => {
        const selected = mark?.color === color;
        return <Pressable key={color} accessibilityRole="button" accessibilityLabel={`${selected ? 'Tirar o grifo' : 'Grifar de'} ${markColorLabels[color].toLowerCase()}`}
          accessibilityState={{ selected }} hitSlop={2} style={s.colorTouch}
          onPress={() => { done(); void keep(mark ?? passage, { ...mark, color: selected ? undefined : color }); }}>
          <View style={[s.color, { backgroundColor: markSwatches[color], borderColor: selected ? colors.accent : 'rgba(0,0,0,0.2)' }, selected && s.colorOn]} />
        </Pressable>;
      })}
    </View>;

  let bar;
  if (selection && !open) {
    const { passage, whole } = selection;
    const mark = markAt(passage);
    const long = passage.place.count > maxPassageWords;
    const act = (next: () => void) => () => { finish(); next(); };
    bar = <View accessibilityLabel="Ferramentas do trecho" style={[s.bar, { bottom: bottom + 10, backgroundColor: colors.raised, borderColor: colors.border }]}>
      {long ? <Text style={[libraryType.body, s.long, { color: colors.secondary }]}>Este trecho é longo demais. Escolha até {maxPassageWords} palavras.</Text> : <>
        <View style={s.barRow}>
          {chooseColor(mark, passage, finish)}
          {passage.place.count <= 5 && <LibraryIconButton icon="user-plus" label="Registrar como personagem" onPress={act(() => setOpen({ kind: 'character',
            name: passage.quote.split(' ').map(bareWord).join(' ').trim(), since: passage.where }))} />}
        </View>
        <View style={s.barRow}>
          <LibraryButton label="Definir" icon="text-search" variant="quiet" style={s.tool} onPress={act(() => setOpen({ kind: 'definition', passage }))} />
          <LibraryButton label="Nota" icon="sticky-note" variant="quiet" style={s.tool} onPress={act(() => setOpen({ kind: 'note', passage: { ...passage, ...mark }, note: mark?.note }))} />
          {/* De uma a três palavras, salva a frase inteira em volta. */}
          <LibraryButton label={mark?.sentence ? 'Salva' : 'Salvar'} accessibleName={mark?.sentence ? 'Tirar dos salvos' : 'Salvar frase'} icon={mark?.sentence ? 'bookmark-check' : 'bookmark-plus'}
            variant="quiet" style={s.tool} onPress={act(() => {
              if (mark) void keep(mark, { ...mark, sentence: !mark.sentence });
              else void keep(passage.place.count <= 3 && whole.place.count <= maxPassageWords ? whole : passage, { sentence: true });
            })} />
        </View>
      </>}
    </View>;
  }

  const mark = open?.kind === 'mark' ? marks.find(({ id }) => id === open.id) : undefined;
  const person = open?.kind === 'person' ? characters.find(({ id }) => id === open.id) : undefined;
  const sources: MapSources = {
    page: !text && loadPage ? { title: `Página ${page}`, load: async () => keepImage((await loadPage(page, new AbortController().signal)).uri) } : undefined,
    pictures: text ? {
      list: () => ask<string[]>('pictures?.()', 'pictures'),
      load: async (index) => keepImageData(await ask<string>(`picture?.(${index})`, 'picture')),
    } : undefined,
  };
  const layer = <>
    {bar}
    {open?.kind === 'definition' && <DefinitionSheet text={open.passage.quote} onClose={close} onKeep={(meaning) => {
      const existing = markAt(open.passage);
      void keep(open.passage, { ...existing, sentence: true, note: existing?.note ?? meaning }).then((done) => { if (done) close(); });
    }} />}
    {open?.kind === 'note' && <NoteSheet quote={open.passage.quote} note={open.note} onClose={close}
      onSave={(note) => keep(open.passage, { ...markAt(open.passage), note })} />}
    {mark && <AppSheet title="Trecho" visible onClose={close}>
      <Text numberOfLines={6} style={[libraryType.body, s.quote, { color: colors.secondary }]}>{mark.quote}</Text>
      {!!mark.note && <Text style={[libraryType.body, { color: colors.text, fontWeight: '600' }]}>{mark.note}</Text>}
      {chooseColor(mark, mark, () => {})}
      <View style={s.wrap}>
        <LibraryButton label="Definir" icon="text-search" variant="secondary" style={s.tool} onPress={() => setOpen({ kind: 'definition', passage: { where: '', ...mark } })} />
        <LibraryButton label={mark.note ? 'Editar nota' : 'Nota'} icon="sticky-note" variant="secondary" style={s.tool}
          onPress={() => setOpen({ kind: 'note', passage: { where: '', ...mark }, note: mark.note })} />
        <LibraryButton label={mark.sentence ? 'Tirar dos salvos' : 'Salvar'} icon={mark.sentence ? 'bookmark-check' : 'bookmark-plus'} variant="secondary" style={s.tool}
          onPress={() => void keep(mark, { ...mark, sentence: !mark.sentence })} />
        <LibraryButton label="Remover" icon="trash-2" variant="danger" style={s.tool} onPress={() => {
          const remove = () => void change((current) => removeFrom(current, 'marks', mark.id));
          close();
          if (mark.note) notify('Remover este trecho?', 'A nota também será apagada.', { label: 'Remover', run: remove });
          else remove();
        }} />
      </View>
    </AppSheet>}
    {person && <AppSheet title={person.name} visible onClose={close} footer={<View style={s.wrap}>
      <LibraryButton label="Personagens" icon="users-round" variant="secondary" style={s.tool} onPress={() => setOpen({ kind: 'notebook', tab: 'characters' })} />
      <LibraryButton label="Editar" icon="pencil" variant="secondary" style={s.tool} onPress={() => setOpen({ kind: 'character', id: person.id })} />
    </View>}>
      <View style={s.person}>
        <Avatar name={person.name} uri={person.avatar} size={72} />
        <View style={s.fill}>
          {!!person.aliases.length && <Text style={[libraryType.body, { color: colors.secondary }]}>Também: {person.aliases.join(', ')}</Text>}
          {!!person.since && <Text style={[libraryType.caption, { color: colors.muted }]}>Desde: {person.since}</Text>}
        </View>
      </View>
      {!!person.about && <Text style={[libraryType.body, { color: colors.text }]}>{person.about}</Text>}
    </AppSheet>}
    {open?.kind === 'character' && <CharacterSheet character={characters.find(({ id }) => id === open.id)} name={open.name} since={open.since} access={access} onClose={close} />}
    {open?.kind === 'notebook' && !!format && <AppSheet title="Anotações da obra" visible onClose={close}>
      <NotebookPanel access={access} format={format} initial={open.tab} sources={sources} since={text ? undefined : `Página ${page}`}
        onOpen={(target) => { close(); go(target); }} />
    </AppSheet>}
  </>;
  return { layer, onMessage, go, notebook, loaded, active: !!open || !!selection, showing: open?.kind === 'notebook' ? open.tab : undefined, available: !!work,
    show: (tab: NotebookTab) => { finish(); setOpen({ kind: 'notebook', tab }); } };
}

const s = StyleSheet.create({
  bar: { position: 'absolute', left: 10, right: 10, zIndex: 3, maxWidth: 460, alignSelf: 'center', marginHorizontal: 'auto', borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth, padding: 6, elevation: 8, boxShadow: '0 8px 28px rgba(0,0,0,0.28)' },
  barRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tool: { flexGrow: 1 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, fill: { flex: 1, minWidth: 0, gap: 4 },
  colors: { flexDirection: 'row' }, colorTouch: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  color: { width: 28, height: 28, borderRadius: 14, borderWidth: 1 }, colorOn: { borderWidth: 3 },
  long: { padding: 10 }, quote: { fontStyle: 'italic' }, person: { flexDirection: 'row', alignItems: 'center', gap: 14 },
});
