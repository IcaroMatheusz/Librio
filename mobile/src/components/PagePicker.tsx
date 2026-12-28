import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, Text, TextInput, StyleSheet, View } from 'react-native';
import { AppSheet } from './AppSheet';
import { LibraryButton, libraryType, themedStyles, useLibraryTheme } from '../design/libraryTheme';

export function PagePicker({ page, total, screen, detail, onDetail, onSelect }: {
  page: number; total: number; screen?: boolean; detail?: string;
  /** Tapping the line under the number shows another way of telling the progress. */
  onDetail?: () => void; onSelect: (page: number) => void;
}) {
  const s = useStyles();
  const { colors } = useLibraryTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const unit = screen ? 'tela' : 'página';
  const jumpLabel = screen ? 'Ir para a tela' : 'Ir para a página';

  function select() {
    const number = Number(draft.trim());
    if (!/^\d+$/.test(draft.trim()) || number < 1 || number > total) {
      setInvalid(true);
      return;
    }
    setOpen(false);
    onSelect(number);
  }

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${jumpLabel}. Atual ${page} de ${total}${detail ? '. ' + detail : ''}`}
        accessibilityHint="Abre o seletor numérico" style={({ pressed }) => [s.trigger, pressed && s.pressed]}
        onPress={() => { setDraft(String(page)); setInvalid(false); setOpen(true); }}>
        <View style={s.position}>
          <Text style={s.number}>{page}</Text>
          <Text style={[libraryType.label, s.detail, { color: colors.secondary }]}>de {total}</Text>
        </View>
        {!!detail && (onDetail ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${detail}. Toque para trocar o que aparece aqui`} hitSlop={6}
            onPress={onDetail} style={({ pressed }) => [s.detailButton, { borderColor: colors.controlBorder }, pressed && s.pressed]}>
            <Text numberOfLines={1} style={[libraryType.caption, s.detail, { color: colors.secondary }]}>{detail}</Text>
          </Pressable>
        ) : <Text numberOfLines={1} style={[libraryType.caption, s.detail, { color: colors.secondary }]}>{detail}</Text>)}
      </Pressable>
      <AppSheet visible={open} title={jumpLabel} onClose={() => setOpen(false)} onShow={() => input.current?.focus()}>
              <Text style={[libraryType.body, { color: colors.secondary }]}>Escolha um número de 1 a {total}.</Text>
              <TextInput ref={input} accessibilityLabel={`Número da ${unit}`} selectTextOnFocus
                value={draft} onChangeText={(value) => { setDraft(value); setInvalid(false); }}
                keyboardType="number-pad" inputMode="numeric" maxLength={12} returnKeyType="go" onSubmitEditing={select}
                style={[s.input, invalid && s.invalid]} />
              {invalid && <Text accessibilityLiveRegion="polite" style={s.error}>Digite um número inteiro de 1 a {total}.</Text>}
              <LibraryButton label="Ir" onPress={select} />
      </AppSheet>
    </>
  );
}

const useStyles = themedStyles(colors => StyleSheet.create({
  trigger: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8, borderRadius: 14 },
  pressed: { opacity: 0.75 },
  position: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detail: { fontVariant: ['tabular-nums'] },
  detailButton: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 },
  number: { minWidth: 52, paddingHorizontal: 10, paddingVertical: 3, textAlign: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.controlBorder,
    backgroundColor: colors.inset, color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  input: { minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.controlBorder, backgroundColor: colors.inset, paddingHorizontal: 12, fontSize: 20, color: colors.text },
  invalid: { borderColor: colors.danger }, error: { color: colors.danger, fontSize: 13 },
}));
