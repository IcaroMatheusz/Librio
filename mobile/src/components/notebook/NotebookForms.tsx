import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LibraryButton, libraryType, useLibraryTheme } from '../../design/libraryTheme';
import { putCharacter, removeFrom, splitAliases, type Character } from '../../lib/notebook';
import { discardImage, pickImage } from '../../lib/notebookImages';
import { newLibraryId } from '../../lib/organization';
import type { NotebookAccess } from '../../lib/useNotebook';
import { FormField } from '../AccountForm';
import { AppSheet, useFeedback } from '../AppSheet';

const tall = { minHeight: 110, textAlignVertical: 'top' } as const;

export function NoteSheet({ quote, note, onSave, onClose }: {
  quote: string; note?: string; onSave: (note: string) => Promise<boolean>; onClose: () => void;
}) {
  const { colors } = useLibraryTheme();
  const [text, setText] = useState(note ?? '');
  const [busy, setBusy] = useState(false);
  return <AppSheet title="Nota" visible onClose={onClose} footer={<LibraryButton label="Salvar" icon="check" disabled={busy || (!text.trim() && !note)}
    onPress={() => { setBusy(true); void onSave(text).then((done) => done ? onClose() : setBusy(false)); }} />}>
    <Text numberOfLines={5} style={[libraryType.body, s.quote, { color: colors.secondary }]}>{quote}</Text>
    <FormField label="O que este trecho significa para você" multiline value={text} maxLength={4000} onChangeText={setText} style={tall} />
  </AppSheet>;
}

export function Avatar({ name, uri, size = 44 }: { name: string; uri?: string; size?: number }) {
  const { colors } = useLibraryTheme();
  const [failed, setFailed] = useState<string>();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={[s.avatar, shape, { backgroundColor: colors.accentSoft }]}>
    {uri && uri !== failed ? <Image source={{ uri }} style={shape} resizeMode="cover" onError={() => setFailed(uri)} />
      : <Text style={{ color: colors.accent, fontSize: size * 0.42, fontWeight: '800' }}>{[...name.trim()][0]?.toLocaleUpperCase('pt-BR')}</Text>}
  </View>;
}

/** Cria ou edita um personagem. `since` é o ponto da leitura em que ele foi registrado. */
export function CharacterSheet({ character, name = '', since, access, onClose }: {
  character?: Character; name?: string; since?: string; access: NotebookAccess; onClose: () => void;
}) {
  const notify = useFeedback();
  const [draft, setDraft] = useState({
    name: character?.name ?? name, aliases: character?.aliases.join(', ') ?? '', about: character?.about ?? '', avatar: character?.avatar,
  });
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...change }));
  // Imagens escolhidas e não usadas saem do aparelho ao fechar.
  const chosen = useRef<string[]>([]);
  const used = useRef(character?.avatar);
  useEffect(() => {
    const images = chosen.current;
    return () => { for (const uri of images) if (uri !== used.current) discardImage(uri); };
  }, []);

  async function pick() {
    setBusy(true);
    try {
      const image = await pickImage();
      if (image) { chosen.current.push(image.uri); set({ avatar: image.uri }); }
    } catch (error) {
      notify('Imagem indisponível', error instanceof Error ? error.message : 'Tente selecionar outra imagem.');
    } finally { setBusy(false); }
  }
  async function save() {
    setBusy(true);
    const done = await access.change((notebook) => putCharacter(notebook, {
      id: character?.id ?? newLibraryId(), name: draft.name, aliases: splitAliases(draft.aliases), about: draft.about,
      avatar: draft.avatar, since: character ? character.since : since,
    }));
    if (!done) { setBusy(false); return; }
    used.current = draft.avatar;
    if (character?.avatar && character.avatar !== draft.avatar) discardImage(character.avatar);
    onClose();
  }
  function remove(target: Character) {
    notify(`Remover ${target.name}?`, 'O nome deixa de ser destacado no texto.', { label: 'Remover', run: () => {
      void access.change((notebook) => removeFrom(notebook, 'characters', target.id)).then((done) => {
        if (!done) return;
        discardImage(target.avatar);
        onClose();
      });
    } });
  }

  return <AppSheet title={character ? 'Editar personagem' : 'Novo personagem'} visible onClose={onClose} footer={<View style={s.actions}>
    {character && <LibraryButton label="Remover" icon="trash-2" variant="danger" disabled={busy} onPress={() => remove(character)} />}
    <LibraryButton label="Salvar" icon="check" style={s.grow} disabled={busy || !draft.name.trim()} onPress={() => void save()} />
  </View>}>
    <View style={s.avatarRow}>
      <Avatar name={draft.name} uri={draft.avatar} size={64} />
      <LibraryButton label={draft.avatar ? 'Trocar avatar' : 'Adicionar avatar'} icon="image" variant="secondary" disabled={busy} onPress={() => void pick()} />
      {!!draft.avatar && <LibraryButton label="Tirar" variant="quiet" onPress={() => set({ avatar: undefined })} />}
    </View>
    <FormField label="Nome" value={draft.name} maxLength={80} onChangeText={(value) => set({ name: value })} />
    <View style={s.field}>
      <FormField label="Outros nomes" value={draft.aliases} maxLength={300} onChangeText={(aliases) => set({ aliases })} />
      <Hint>Separados por vírgula. Também são reconhecidos no texto.</Hint>
    </View>
    <FormField label="Quem é" multiline value={draft.about} maxLength={2000} onChangeText={(about) => set({ about })} style={tall} />
  </AppSheet>;
}

export function Hint({ children }: { children: string }) {
  const { colors } = useLibraryTheme();
  return <Text style={[libraryType.caption, { color: colors.muted, fontSize: 13, lineHeight: 19 }]}>{children}</Text>;
}

const s = StyleSheet.create({
  quote: { fontStyle: 'italic' }, field: { gap: 6 }, grow: { flex: 1 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  actions: { flexDirection: 'row', gap: 8 },
});
