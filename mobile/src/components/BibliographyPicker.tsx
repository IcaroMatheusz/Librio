import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { LibraryButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { catalogFields, catalogReference, describeCatalogResult, searchPublicCatalog, selectCatalogFields, type CatalogField, type CatalogResult } from '../lib/publicBibliography';
import type { Editorial } from '../lib/organization';
import { FormField } from './AccountForm';

export function BibliographyPicker({ current, apply }: { current: Editorial; apply: (data: Editorial) => void }) {
  const { colors } = useLibraryTheme();
  const [title, setTitle] = useState('');
  const [results, setResults] = useState<CatalogResult[]>();
  const [choice, setChoice] = useState<CatalogResult>();
  const [selected, setSelected] = useState<Set<CatalogField>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    try { await task(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Consulta indisponível.');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function search() {
    if (busy || title.trim().length < 2) return;
    setChoice(undefined);
    setResults(undefined);
    void run(async (signal) => {
      const result = await searchPublicCatalog(title, signal);
      if (!signal.aborted) setResults(result);
    });
  }
  function select(result: CatalogResult) {
    setChoice(result);
    setSelected(new Set(catalogFields.filter(([field]) => result[field] && !current[field]).map(([field]) => field)));
    void run(async (signal) => {
      const detailed = await describeCatalogResult(result, signal);
      if (!signal.aborted) setChoice(detailed);
    });
  }
  function toggle(field: CatalogField) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(field)) next.delete(field); else next.add(field);
      return next;
    });
  }

  return <View style={s.panel}>
    <Text style={[libraryType.body, { color: colors.secondary }]}>A Open Library recebe o título que você digitar e enviar. Confira a edição antes de aplicar os dados.</Text>
    <FormField label="Título para pesquisa" value={title} onChangeText={setTitle} onSubmitEditing={search} maxLength={140} />
    <LibraryButton label={busy ? 'Consultando…' : 'Buscar metadados'} icon="search" disabled={busy || title.trim().length < 2} onPress={search} />
    {!!error && <Text accessibilityLiveRegion="polite" style={[libraryType.caption, { color: colors.danger }]}>{error}</Text>}
    {!choice && results?.map((result) => <Pressable key={result.reference} accessibilityRole="button" accessibilityLabel={result.title}
      onPress={() => select(result)} style={[s.row, { borderColor: colors.border }]}>
      <View style={[s.thumb, { backgroundColor: colors.accentSoft }]}>
        {result.cover ? <Image source={{ uri: result.cover }} style={StyleSheet.absoluteFill} /> : <Lucide name="book-open" color={colors.accent} size={20} />}
      </View>
      <View style={s.grow}>
        <Text style={[libraryType.label, { color: colors.text }]}>{result.title}</Text>
        <Text style={[libraryType.caption, { color: colors.secondary }]}>{[result.author, result.year, result.publisher].filter(Boolean).join(' · ')}</Text>
      </View>
      <Lucide name="chevron-right" size={17} color={colors.muted} />
    </Pressable>)}
    {!choice && results?.length === 0 && <Text style={[libraryType.body, { color: colors.secondary }]}>Nenhum título encontrado. Tente outra grafia.</Text>}
    {choice && <>
      <View style={[s.row, { borderColor: colors.border }]}>
        {!!choice.cover && <Image source={{ uri: choice.cover }} style={s.thumb} />}
        <View style={s.grow}>
          <Text style={[libraryType.section, { color: colors.text }]}>{choice.title}</Text>
          <Text style={[libraryType.caption, { color: colors.secondary }]}>{[choice.author, choice.year, choice.publisher].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      {catalogFields.map(([field, label]) => choice[field] && <Pressable key={field} accessibilityRole="checkbox" accessibilityLabel={label}
        aria-checked={selected.has(field)} accessibilityState={{ checked: selected.has(field) }}
        style={[s.row, { borderColor: colors.border }]} onPress={() => toggle(field)}>
        <Lucide name={selected.has(field) ? 'square-check' : 'square'} color={selected.has(field) ? colors.accent : colors.muted} size={20} />
        <View style={s.grow}>
          <Text style={[libraryType.label, { color: colors.text }]}>{label}</Text>
          {field !== 'cover' && <Text style={[libraryType.caption, { color: colors.secondary }]}>{choice[field]}</Text>}
          {!!current[field] && <Text style={[libraryType.caption, { color: colors.secondary }]}>Já preenchido na biblioteca</Text>}
        </View>
      </Pressable>)}
      <LibraryButton label="Aplicar campos selecionados" icon="check" disabled={!selected.size} onPress={() => apply(selectCatalogFields(current, choice, selected))} />
      <LibraryButton label="Ver outros resultados" variant="quiet" onPress={() => { pending.current?.abort(); setBusy(false); setChoice(undefined); }} />
      <LibraryButton label="Ver fonte na Open Library" variant="quiet" icon="external-link" onPress={() => {
        const url = catalogReference(choice.reference);
        if (url) void Linking.openURL(url).catch(() => {});
      }} />
    </>}
  </View>;
}

const s = StyleSheet.create({
  panel: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 45, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  grow: { flex: 1, minWidth: 0 },
  thumb: { width: 42, height: 62, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: 5 },
});
