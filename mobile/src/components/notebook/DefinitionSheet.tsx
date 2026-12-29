import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { LibraryButton, libraryType, useLibraryTheme } from '../../design/libraryTheme';
import { defineWord, dictionaryTerm, translateLink, type Definition } from '../../lib/dictionary';
import { AppSheet } from '../AppSheet';

type Result = { term: string; value?: Definition; error?: string };

/** Significado no Wikcionário e atalho para o Google Tradutor. Só o texto escolhido sai do aparelho. */
export function DefinitionSheet({ text, onKeep, onClose }: { text: string; onKeep: (meaning?: string) => void; onClose: () => void }) {
  const { colors } = useLibraryTheme();
  const [followed, setFollowed] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const [all, setAll] = useState(false);
  const term = followed ?? dictionaryTerm(text);
  const current = result?.term === term ? result : undefined;
  const value = current?.value;
  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    defineWord(term, controller.signal).then(
      (found) => { if (!controller.signal.aborted) setResult({ term, value: found }); },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ term, error: error instanceof Error ? error.message : 'Não foi possível consultar o dicionário.' }); },
    );
    return () => controller.abort();
  }, [attempt, term]);

  const limit = all ? Number.POSITIVE_INFINITY : 3;
  const portuguese = value?.languages.some(({ name }) => name === 'Português');
  const languages = value?.languages.filter(({ name }) => all || !portuguese || name === 'Português');
  const more = value && languages && (all || languages.length < value.languages.length
    || languages.some(({ meanings }) => meanings.some(({ senses }) => senses.length > 3)));
  const open = (url: string) => void Linking.openURL(url).catch(() => {});
  const copy = [libraryType.body, { color: colors.secondary }];

  return <AppSheet title={(value?.word ?? term ?? text).slice(0, 80)} visible onClose={onClose} footer={<View style={s.actions}>
    <LibraryButton label="Google Tradutor" accessibleName="Abrir no Google Tradutor" icon="languages" variant="secondary" style={s.grow}
      onPress={() => open(translateLink(followed ?? term ?? text, portuguese))} />
    {!!term && <LibraryButton label="Guardar palavra" icon="bookmark-plus" variant="secondary" style={s.grow}
      onPress={() => onKeep(value?.languages[0].meanings[0].senses[0].text)} />}
  </View>}>
    {!term && <Text style={copy}>O dicionário procura palavras e expressões curtas. Para um trecho maior, use a tradução.</Text>}
    {!!term && !current && <Text accessibilityLiveRegion="polite" style={copy}>Procurando no Wikcionário…</Text>}
    {!!current?.error && <View style={s.start}>
      <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.danger }]}>{current.error}</Text>
      <LibraryButton label="Tentar de novo" variant="quiet" onPress={() => { setResult(undefined); setAttempt((count) => count + 1); }} />
    </View>}
    {current && !current.error && !value && <Text style={copy}>O Wikcionário não tem “{term}”. Você ainda pode abrir a tradução.</Text>}
    {languages?.map(({ name, meanings }) => <View key={name} style={s.language}>
      {name !== 'Português' && <Text style={[libraryType.label, { color: colors.accent }]}>{name}</Text>}
      {meanings.map(({ kind, detail, senses }, index) => <View key={index} style={s.meaning}>
        <Text style={[libraryType.caption, { color: colors.muted }]}>{[kind, detail].filter(Boolean).join(' · ')}</Text>
        {senses.slice(0, limit).map((sense, position) => <View key={position} style={s.sense}>
          <Text style={[libraryType.body, { color: colors.muted }]}>{position + 1}.</Text>
          <View style={s.grow}>
            <Text selectable style={[libraryType.body, { color: colors.text }]}>{sense.text}</Text>
            {all && !!sense.example && <Text style={[libraryType.caption, s.example, { color: colors.secondary }]}>{sense.example}</Text>}
          </View>
        </View>)}
      </View>)}
    </View>)}
    {!!value?.translations.length && <View style={[s.translations, { borderTopColor: colors.border }]}>
      {value.translations.map(({ language, words }) => <Text key={language} style={[libraryType.body, { color: colors.text }]}>
        <Text style={{ color: colors.muted }}>{language}: </Text>{words.join(', ')}
      </Text>)}
    </View>}
    <View style={s.links}>
      {!!value?.base && <LibraryButton label={`Ver “${value.base}”`} variant="quiet" onPress={() => setFollowed(value.base)} />}
      {more && <LibraryButton label={all ? 'Mostrar menos' : 'Todos os significados'} variant="quiet" onPress={() => setAll(!all)} />}
      {value && <LibraryButton label="Wikcionário, CC BY-SA" icon="external-link" variant="quiet" onPress={() => open(value.page)} />}
    </View>
  </AppSheet>;
}

const s = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, grow: { flex: 1 }, start: { alignItems: 'flex-start', gap: 4 },
  language: { gap: 6 }, meaning: { gap: 6 }, sense: { flexDirection: 'row', gap: 8 }, example: { fontStyle: 'italic', marginTop: 2 },
  translations: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', marginLeft: -13 },
});
