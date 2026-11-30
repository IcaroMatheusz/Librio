import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { LibraryButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import type { Editorial } from '../lib/organization';
import { FormField } from './AccountForm';
import { AppSheet } from './AppSheet';

const fields = [['author', 'Autoria'], ['publisher', 'Editora'], ['category', 'Categoria']] as const;
type Field = typeof fields[number][0];

export function BatchMetadata({ count, close, save }: { count: number; close: () => void; save: (patch: Editorial) => Promise<void> }) {
  const { colors } = useLibraryTheme();
  const [selected, setSelected] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function submit() {
    setBusy(true);
    setFailed(false);
    try { await save(Object.fromEntries(Object.entries(selected).map(([field, value]) => [field, value.trim()]))); close(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <AppSheet title="Editar metadados em lote" visible onClose={() => { if (!busy) close(); }} footer={
    <LibraryButton label="Aplicar alterações" icon="check" disabled={busy || !Object.keys(selected).length} onPress={() => void submit()} />
  }>
    <Text style={[libraryType.body, { color: colors.secondary }]}>
      Escolha quais campos alterar em {count} {count === 1 ? 'obra' : 'obras'}. Um campo ativado e vazio será limpo.
    </Text>
    {fields.map(([key, label]) => <View key={key}>
      <View style={s.row}>
        <Text style={[libraryType.label, { color: colors.text }]}>{label}</Text>
        <Switch accessibilityLabel={'Alterar ' + label.toLowerCase()} value={key in selected} onValueChange={(checked) => {
          setSelected((previous) => {
            const next = { ...previous };
            if (checked) next[key] = ''; else delete next[key];
            return next;
          });
        }} />
      </View>
      {key in selected && <FormField label={label} value={selected[key] ?? ''} maxLength={key === 'category' ? 100 : 160} onChangeText={(value) => setSelected({ ...selected, [key]: value })} />}
    </View>)}
    {failed && <Text accessibilityLiveRegion="polite" style={[libraryType.caption, { color: colors.danger }]}>Não foi possível salvar. Tente novamente.</Text>}
  </AppSheet>;
}

const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 } });
