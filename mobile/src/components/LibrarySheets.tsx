import { useCallback, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormScrollView } from './FormScrollView';
import { useReducedMotion } from 'react-native-reanimated';
import { LibraryButton, LibraryIconButton, LibraryProgress, libraryMetrics, libraryType, useLibraryTheme, type LibraryIcon } from '../design/libraryTheme';
import { formatBytes, type StorageInfo } from '../lib/account';
import { removeBook, updateBook, updateBookCover } from '../lib/library';
import { changeLocalCategory, changeLocalCover, localCategory, localTitle, removeLocalSelection, removeManagedLocalCopy, retireLocalWork,
  renameLocalCategory, restoreLocalCover, updateLocalInfo } from '../lib/local';
import { supportedFormats, type Book, type LocalBook } from '../lib/types';
import { restartIntoUpdate, type AppUpdate } from '../lib/updates';
import { defaultLibraryFilters, type LibraryEntry, type LibraryFilters } from '../lib/libraryEntries';
import { AppearancePreferences } from './AppearancePreferences';
import { useReaderSettings } from './ReaderSettings';

type LocalSheet = { kind: 'local'; book: LocalBook; cover?: string } | { kind: 'category'; category: string };
export type LibrarySheet = LocalSheet | { kind: 'cloud'; book: Book; cover?: string } | { kind: 'preferences' } | { kind: 'folders' }
  | { kind: 'add' } | { kind: 'filters' } | { kind: 'storage' } | { kind: 'work'; entry: LibraryEntry };
type Notice = { title: string; message: string; tone: 'error' | 'success' };
type Confirmation = { title: string; message: string; label: string; action: () => Promise<void> };
type Perform = (action: () => Promise<unknown>) => Promise<void>;

export function useLibraryFeedback() {
  const [queue, setQueue] = useState<Notice[]>([]);
  const notify = useCallback((title: string, message: string, tone: Notice['tone'] = 'error') => {
    Keyboard.dismiss();
    setQueue((previous) => [...previous, { title, message, tone }]);
  }, []);
  const dismissNotice = useCallback(() => setQueue((previous) => previous.slice(1)), []);
  return { notice: queue[0], notify, dismissNotice };
}

type Props = ReturnType<typeof useLibraryFeedback> & {
  sheet: LibrarySheet | null;
  onClose: () => void;
  onOpen: (sheet: LibrarySheet) => void;
  folders: Map<string, { name: string; count: number }>;
  cover?: string | null;
  update: AppUpdate | null;
  onDismissUpdate: () => void;
  onDownloaded: () => void;
  busy: boolean;
  perform: Perform;
  account?: string;
  filters: LibraryFilters;
  categories: string[];
  onFilter: (filters: LibraryFilters) => void;
  storage: StorageInfo | null;
  quotaLoaded: boolean;
  syncProgress: boolean;
  onChangeSync: (enabled: boolean) => void;
  onStorage: () => void;
  onManageCopies: (location: LibraryFilters['location']) => void;
  onImport: (folder: boolean) => void;
  onCloudAdd: () => void;
  onRead: (entry: LibraryEntry, remote?: boolean) => void;
  onVolume: (book: Book) => void;
  onUpload: (entry: LibraryEntry) => void;
  onPin: (entry: LibraryEntry) => void;
};

export function LibrarySheets({ sheet, onClose, onOpen, folders, cover, update, onDismissUpdate, onDownloaded, notice, notify, dismissNotice, busy, perform,
  account, filters, categories, onFilter, storage, quotaLoaded, syncProgress, onChangeSync, onStorage, onManageCopies,
  onImport, onCloudAdd, onRead, onVolume, onUpload, onPin }: Props) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { colors } = useLibraryTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width - insets.left - insets.right >= 600 && height - insets.top - insets.bottom >= 380;
  const reducedMotion = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const overlay = notice ?? confirmation;
  const visible = !!(overlay || sheet || update);

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [sheet, overlay, update]);

  function dismiss() {
    if (notice) dismissNotice();
    else if (confirmation) setConfirmation(null);
    else if (busy) return;
    else if (sheet) onClose();
    else if (update) onDismissUpdate();
  }

  function removeLocal(selection: Parameters<typeof removeLocalSelection>[0], name: string) {
    Keyboard.dismiss();
    setConfirmation({
      title: 'Remover da estante?', label: 'Remover da estante',
      message: `“${name}” sairá da seleção do Librio. Os arquivos originais permanecem no aparelho.`,
      action: async () => {
        await removeLocalSelection(selection, account);
        if (sheet?.kind !== 'folders') onClose();
      },
    });
  }

  function removeCloud(book: Book) {
    Keyboard.dismiss();
    setConfirmation({
      title: 'Remover cópia da nuvem?', label: 'Remover da nuvem',
      message: `A cópia de “${book.title}” será excluída da sua conta. Se for a única cópia, a obra sairá do acervo. As cópias salvas no aparelho continuam disponíveis.`,
      action: async () => { await removeBook(book); onClose(); },
    });
  }

  function confirmLocalCopyRemoval(entry: LibraryEntry) {
    if (!entry.linked || !entry.local || !entry.book || entry.book.user_id !== account) return;
    const { local, book } = entry;
    setConfirmation({
      title: 'Remover cópia local?', label: 'Remover cópia local',
      message: `A cópia de “${entry.title}” salva pelo Librio será removida deste aparelho. A cópia na nuvem e os arquivos originais de outras pastas continuam disponíveis.`,
      action: async () => { await removeManagedLocalCopy(local, book); onClose(); },
    });
  }

  function confirmWorkRemoval(entry: LibraryEntry) {
    const { book, local } = entry;
    if (book && book.user_id !== account) return;
    setConfirmation({
      title: 'Excluir obra?', label: 'Excluir obra',
      message: 'A obra sairá do acervo. As cópias gerenciadas pelo Librio serão excluídas. Arquivos de origem e histórico de leitura serão preservados.',
      action: async () => {
        if (book) await removeBook(book);
        if (local) await retireLocalWork(local);
        onClose();
      },
    });
  }

  const closeLabel = sheet?.kind === 'preferences' && !overlay ? 'Fechar preferências' : 'Fechar';
  const editing = sheet?.kind === 'local' || sheet?.kind === 'cloud';
  const bookCover = sheet?.kind === 'work' ? sheet.entry.cover : editing ? cover ?? sheet.cover : undefined;
  const heading = overlay?.title ?? (sheet ? sheetTitle(sheet) : update?.kind === 'ready' ? `Librio ${update.version} pronto` : `Librio ${update?.version ?? ''} disponível`);
  const detail = sheet?.kind === 'local'
    ? [sheet.book.format.toUpperCase(), sheet.book.size > 0 && formatBytes(sheet.book.size), 'No aparelho'].filter(Boolean).join(' · ')
    : sheet?.kind === 'cloud'
      ? [sheet.book.file_type.toUpperCase(), sheet.book.file_size > 0 && formatBytes(sheet.book.file_size), 'Nuvem'].filter(Boolean).join(' · ')
      : sheet?.kind === 'work' ? [sheet.entry.format.toUpperCase(), sheet.entry.offline && 'Disponível offline',
        sheet.entry.detail].filter(Boolean).join(' · ') : undefined;

  return (
    <Modal transparent visible={visible} animationType={reducedMotion ? 'none' : 'fade'} onRequestClose={dismiss}
      statusBarTranslucent navigationBarTranslucent={Platform.OS !== 'android'} supportedOrientations={['portrait', 'landscape']}>
      <View style={[s.root, { backgroundColor: colors.scrim }]}>
        <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={dismiss} />
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[s.stage, wide && s.wideStage, { paddingTop: insets.top + 12, paddingLeft: insets.left + (wide ? 16 : 0),
            paddingRight: insets.right + (wide ? 16 : 0), paddingBottom: wide ? insets.bottom + 12 : 0 }]}>
          <View accessibilityViewIsModal style={[s.panel, { backgroundColor: colors.raised, borderTopLeftRadius: libraryMetrics.radius.sheet,
            borderTopRightRadius: libraryMetrics.radius.sheet, paddingBottom: wide ? 20 : Math.max(insets.bottom, 8) + 8 },
            wide && { borderRadius: libraryMetrics.radius.sheet }]}>
            {!wide && <View accessible={false} style={[s.handle, { backgroundColor: colors.controlBorder }]} />}
            <View style={s.header}>
              {!overlay && !!bookCover && <Image accessible={false} source={{ uri: bookCover }} resizeMode="cover" style={s.cover} />}
              <View style={s.titleBlock}>
                <Text accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={2} style={[s.heading, { color: colors.text }]}>{heading}</Text>
                {!overlay && !!detail && <Text style={[s.detail, { color: colors.muted }]}>{detail}</Text>}
              </View>
              <LibraryIconButton icon="x" label={closeLabel} onPress={dismiss} disabled={busy && !overlay} />
            </View>
            <FormScrollView ref={scroll} keyboardDismissMode="on-drag" style={s.scroll}
              contentContainerStyle={s.content}>
              {overlay && (
                <View style={s.group}>
                  <Text accessibilityLiveRegion="polite" style={[s.message, { color: colors.secondary }]}>{overlay.message}</Text>
                  {notice ? <LibraryButton label="Entendi" icon={notice.tone === 'success' ? 'check' : undefined} onPress={dismissNotice} /> : confirmation && (
                    <View style={s.confirmRow}>
                      <LibraryButton label="Cancelar" variant="secondary" onPress={() => setConfirmation(null)} style={s.confirmAction} />
                      <LibraryButton label={confirmation.label} icon="trash-2" variant="danger" style={s.confirmAction} disabled={busy}
                        onPress={() => { setConfirmation(null); void perform(confirmation.action); }} />
                    </View>
                  )}
                </View>
              )}
              <View style={overlay ? s.hidden : s.group} accessibilityElementsHidden={!!overlay}
                importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}>
                {sheet?.kind === 'preferences' && <>
                  <Preferences notify={notify} />
                  <RowGroup>
                    <MenuRow label="Gerenciar categorias" icon="tags" disabled={busy} onPress={() => onOpen({ kind: 'filters' })} />
                    <MenuRow label="Pastas selecionadas" icon="folders" disabled={busy} onPress={() => onOpen({ kind: 'folders' })} />
                    {!!account && <MenuRow label="Armazenamento e sincronização" icon="hard-drive" disabled={busy} onPress={onStorage} />}
                  </RowGroup>
                </>}
                {sheet?.kind === 'add' && <RowGroup>
                  <MenuRow label="Importar arquivos" icon="file-plus-2" description="Adicione uma ou mais obras para ler neste aparelho."
                    disabled={busy} onPress={() => onImport(false)} />
                  <MenuRow label="Importar pasta" icon="folder-plus" description={Platform.OS === 'android'
                    ? 'Adicione as obras de uma pasta e de suas subpastas.' : 'A seleção de pasta está disponível no Android.'}
                    disabled={busy || Platform.OS !== 'android'} onPress={() => onImport(true)} />
                  <MenuRow label="Adicionar à nuvem" icon="upload" description={account
                    ? 'Envie uma obra para acessá-la em outros dispositivos.' : 'Entre na sua conta para usar esta opção.'} disabled={busy} onPress={onCloudAdd} />
                </RowGroup>}
                {sheet?.kind === 'filters' && <FilterEditor initial={filters} categories={categories} account={!!account}
                  onApply={onFilter} onCategory={(category) => onOpen({ kind: 'category', category })} />}
                {sheet?.kind === 'storage' && <StorageSettings storage={storage} quotaLoaded={quotaLoaded} busy={busy}
                  sync={syncProgress} onSync={onChangeSync} onManage={onManageCopies} />}
                {sheet?.kind === 'work' && <WorkMenu entry={sheet.entry} busy={busy} account={account}
                  onRead={onRead} onVolume={onVolume} onEdit={onOpen} onUpload={onUpload} onPin={onPin}
                  onRemoveOffline={confirmLocalCopyRemoval}
                  onRemoveShelf={confirmWorkRemoval} />}
                {sheet?.kind === 'folders' && (
                  <>
                    {folders.size === 0 && <Text style={[s.message, { color: colors.secondary }]}>As pastas importadas aparecerão aqui.</Text>}
                    {[...folders].map(([uri, folder]) => (
                      <View key={uri} style={[s.folder, { borderBottomColor: colors.border }]}>
                        <Lucide name="folder" size={20} color={colors.muted} accessible={false} />
                        <View style={s.titleBlock}>
                          <Text style={[s.rowLabel, { color: colors.text }]}>{folder.name}</Text>
                          <Text style={[s.detail, { color: colors.muted }]}>{folder.count} {folder.count === 1 ? 'obra' : 'obras'}</Text>
                        </View>
                        <LibraryIconButton icon="folder-minus" label={`Remover pasta ${folder.name}`} color={colors.danger}
                          disabled={busy} onPress={() => removeLocal({ folder: uri }, folder.name)} />
                      </View>
                    ))}
                  </>
                )}
                {sheet?.kind === 'cloud' && <CloudEditor key={sheet.book.id} book={sheet.book} busy={busy} perform={perform}
                  onClose={onClose} remove={() => removeCloud(sheet.book)} />}
                {(sheet?.kind === 'local' || sheet?.kind === 'category') && <LocalEditor
                  key={sheet.kind === 'local' ? `book:${sheet.book.uri}` : `category:${sheet.category}`}
                  sheet={sheet} busy={busy} perform={perform} onClose={onClose} remove={removeLocal} account={account} />}
                {!sheet && update?.kind === 'ready' && (
                  <>
                    <Text style={[s.message, { color: colors.secondary }]}>A nova versão já foi baixada. Reinicie o app para usar agora, ou ela entra na próxima vez que você abrir o Librio.</Text>
                    <LibraryButton label="Reiniciar agora" icon="refresh-cw" disabled={busy} onPress={() => {
                      void restartIntoUpdate().catch(() => notify('Não foi possível reiniciar', 'Feche o Librio e abra de novo para usar a nova versão.'));
                    }} />
                    <LibraryButton label="Depois" variant="quiet" onPress={onDismissUpdate} />
                  </>
                )}
                {!sheet && update?.kind === 'apk' && (
                  <>
                    <Text style={[s.message, { color: colors.secondary }]}>Baixe o APK para instalar a nova versão no seu aparelho.</Text>
                    <LibraryButton label="Baixar atualização" icon="download" onPress={() => {
                      void Linking.openURL(update.downloadUrl).then(onDownloaded).catch(() => notify('Download indisponível', 'Confira sua conexão e tente novamente.'));
                    }} />
                    <LibraryButton label="Agora não" variant="quiet" onPress={onDismissUpdate} />
                  </>
                )}
                {busy && !!sheet && (
                  <ActivityIndicator accessibilityRole="progressbar" accessibilityLabel="Atualizando a estante" color={colors.accent} />
                )}
              </View>
            </FormScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function sheetTitle(sheet: LibrarySheet) {
  switch (sheet.kind) {
    case 'local': return localTitle(sheet.book.name);
    case 'category': return 'Editar categoria';
    case 'cloud': return 'Editar obra';
    case 'folders': return 'Pastas selecionadas';
    case 'preferences': return 'Preferências de leitura';
    case 'add': return 'Adicionar obra';
    case 'filters': return 'Filtros avançados';
    case 'storage': return 'Armazenamento e sincronização';
    case 'work': return sheet.entry.title;
  }
}

function Preferences({ notify }: Pick<Props, 'notify'>) {
  const { turn, setTurn, reducedMotion } = useReaderSettings();
  const storageError = () => notify('Preferência não salva', 'Tente novamente para salvar sua escolha.');
  return <AppearancePreferences turn={turn} onTurn={value => setTurn(value, storageError)} reduced={reducedMotion} />;
}

function WorkMenu({ entry, busy, account, onRead, onVolume, onEdit, onUpload, onPin, onRemoveShelf, onRemoveOffline }: {
  entry: LibraryEntry; busy: boolean; account?: string;
  onRead: Props['onRead']; onVolume: Props['onVolume']; onEdit: Props['onOpen'];
  onUpload: Props['onUpload']; onPin: Props['onPin'];
  onRemoveShelf: (entry: LibraryEntry) => void; onRemoveOffline: (entry: LibraryEntry) => void;
}) {
  const { local, book } = entry;
  return (
    <RowGroup>
      <MenuRow label={entry.checkpoint.lastReadAt || entry.checkpoint.percent ? 'Continuar leitura' : 'Ler obra'} icon="book-open"
        disabled={busy} onPress={() => onRead(entry)} />
      {book && <MenuRow label="Gerenciar volume" icon="library-big" disabled={busy} onPress={() => onVolume(book)} />}
      {(local || book) && <MenuRow label="Editar informações" icon="pencil" disabled={busy}
        onPress={() => local ? onEdit({ kind: 'local', book: local, cover: entry.cover }) : book && onEdit({ kind: 'cloud', book, cover: entry.cover })} />}
      {local && book && <MenuRow label="Gerenciar cópia na nuvem" icon="cloud" description="Edite os dados ou remova a cópia da sua conta."
        disabled={busy} onPress={() => onEdit({ kind: 'cloud', book, cover: entry.cover })} />}
      {local && book && entry.offline && !entry.linked && <MenuRow label="Ler cópia da nuvem" icon="cloud"
        disabled={busy} onPress={() => onRead(entry, true)} />}
      {!!account && local && entry.offline && !book &&
        <MenuRow label="Enviar para a nuvem" icon="upload" description="Mantém a leitura disponível neste aparelho."
          disabled={busy} onPress={() => onUpload(entry)} />}
      {book && !entry.offline && <MenuRow label="Disponibilizar offline" icon="download"
        description="Salve uma cópia para ler sem internet." disabled={busy} onPress={() => onPin(entry)} />}
      {book && local && entry.offline && entry.linked && <MenuRow label="Remover cópia local" icon="smartphone"
        description="A cópia na nuvem continua disponível." disabled={busy} onPress={() => onRemoveOffline(entry)} />}
      {(local || book) && <MenuRow label="Excluir obra do acervo"
        icon="book-minus" danger disabled={busy} onPress={() => onRemoveShelf(entry)} />}
    </RowGroup>
  );
}

function FilterEditor({ initial, categories, account, onApply, onCategory }: {
  initial: LibraryFilters; categories: string[]; account: boolean;
  onApply: (filters: LibraryFilters) => void; onCategory: (category: string) => void;
}) {
  const [filters, setFilters] = useState(initial);
  const { colors } = useLibraryTheme();
  const locations = [
    { value: 'all', label: 'Qualquer localização' }, { value: 'local', label: 'No aparelho' },
    { value: 'cloud', label: 'Na nuvem' }, { value: 'both', label: 'Nos dois' },
  ] as const;
  const order = [
    { value: 'default', label: 'Ordem do acervo' }, { value: 'title', label: 'Título' },
    { value: 'recent', label: 'Leitura recente' }, { value: 'progress', label: 'Progresso' },
  ] as const;
  return (
    <>
      {account && <FilterChoices label="Localização" value={filters.location} options={locations}
        select={(location) => setFilters({ ...filters, location })} />}
      <FilterChoices label="Formato" value={filters.format} options={[
        { value: 'all', label: 'Todos os formatos' }, ...supportedFormats.map((format) => ({ value: format, label: format.toUpperCase() })),
      ]} select={(format) => setFilters({ ...filters, format })} />
      <FilterChoices label="Agrupamento" value={filters.grouping} options={[
        { value: 'all', label: 'Agrupar séries e volumes' }, { value: 'files', label: 'Todos os arquivos' },
        { value: 'series', label: 'Só séries' }, { value: 'individual', label: 'Só obras independentes' },
      ]} select={(grouping) => setFilters({ ...filters, grouping })} />
      <View style={s.switchRow}>
        <Text style={[s.rowLabel, s.grow, { color: colors.text }]}>Exibir obras pertencentes a volumes</Text>
        <Switch accessibilityLabel="Exibir obras pertencentes a volumes" value={filters.showVolumeWorks}
          trackColor={{ true: colors.accent, false: colors.controlBorder }} onValueChange={(showVolumeWorks) => setFilters({ ...filters, showVolumeWorks })} />
      </View>
      <View style={s.switchRow}>
        <Text style={[s.rowLabel, s.grow, { color: colors.text }]}>Somente disponíveis offline</Text>
        <Switch accessibilityLabel="Somente disponíveis offline" value={filters.offline}
          trackColor={{ true: colors.accent, false: colors.controlBorder }} onValueChange={(offline) => setFilters({ ...filters, offline })} />
      </View>
      {!!categories.length && <>
        <FilterChoices label="Categoria" value={filters.category}
          options={[{ value: '', label: 'Todas as categorias' }, ...categories.map((category) => ({ value: category, label: category }))]}
          select={(category) => setFilters({ ...filters, category })} />
        {!!filters.category && <LibraryButton label="Editar categoria selecionada" variant="quiet" icon="pencil" onPress={() => onCategory(filters.category)} />}
      </>}
      <FilterChoices label="Ordenar por" value={filters.sort} options={order} select={(sort) => setFilters({ ...filters, sort })} />
      <View style={s.confirmRow}>
        <LibraryButton label="Limpar" variant="secondary" style={s.confirmAction} onPress={() => setFilters(defaultLibraryFilters)} />
        <LibraryButton label="Aplicar filtros" icon="check" style={s.confirmAction} onPress={() => onApply(filters)} />
      </View>
    </>
  );
}

function FilterChoices<T extends string>({ label, value, options, select }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; select: (value: T) => void;
}) {
  const { colors } = useLibraryTheme();
  return <View style={s.field}>
    <Text style={[s.label, { color: colors.secondary }]}>{label}</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.confirmRow}>
      {options.map((option) => <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: option.value === value }}
        onPress={() => select(option.value)}
        style={[s.filterChoice, { backgroundColor: option.value === value ? colors.accentSoft : colors.inset }]}>
        <Text style={[libraryType.label, { color: option.value === value ? colors.accent : colors.secondary }]}>{option.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}

function StorageSettings({ storage, quotaLoaded, busy, sync, onSync, onManage }: {
  storage: StorageInfo | null; quotaLoaded: boolean; busy: boolean; sync: boolean; onSync: (value: boolean) => void;
  onManage: (location: LibraryFilters['location']) => void;
}) {
  const { colors } = useLibraryTheme();
  return (
    <>
      <View style={s.field}>
        <Text style={[s.label, { color: colors.secondary }]}>Espaço na nuvem</Text>
        {storage ? <>
          <LibraryProgress label="Espaço utilizado" value={storage.max_bytes ? storage.used_bytes / storage.max_bytes * 100 : 0} />
          <Text style={[s.message, { color: colors.text }]}>{formatBytes(storage.used_bytes)} usados de {formatBytes(storage.max_bytes)}</Text>
          <Text style={[s.detail, { color: colors.muted }]}>{formatBytes(Math.max(0, storage.max_bytes - storage.used_bytes))} disponíveis</Text>
        </> : <Text style={[s.message, { color: colors.muted }]}>{quotaLoaded ? 'Conecte-se à internet para consultar o espaço.' : 'Consultando espaço…'}</Text>}
      </View>
      <View style={s.switchRow}>
        <View style={s.grow}>
          <Text style={[s.rowLabel, { color: colors.text }]}>Sincronizar progresso</Text>
          <Text style={[s.detail, { color: colors.muted }]}>Atualize a leitura das suas obras na nuvem entre dispositivos.</Text>
        </View>
        <Switch accessibilityLabel="Sincronizar progresso" disabled={busy} value={sync}
          trackColor={{ true: colors.accent, false: colors.controlBorder }} onValueChange={onSync} />
      </View>
      <RowGroup>
        <MenuRow label="Arquivos na nuvem" icon="cloud" disabled={busy} onPress={() => onManage('cloud')} />
        <MenuRow label="Cópias no aparelho" icon="smartphone" disabled={busy} onPress={() => onManage('local')} />
      </RowGroup>
    </>
  );
}

type EditorProps = { busy: boolean; perform: Perform; onClose: () => void };

function CloudEditor({ book, busy, perform, onClose, remove }: EditorProps & { book: Book; remove: () => void }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author ?? '');
  return (
    <>
      <Field label="Título" value={title} onChangeText={setTitle} maxLength={200} busy={busy} />
      <Field label="Autor" value={author} onChangeText={setAuthor} maxLength={160} busy={busy} />
      <LibraryButton label="Salvar" icon="check" disabled={busy || !title.trim()} onPress={() => void perform(async () => {
        await updateBook(book.id, title, author); onClose();
      })} />
      <RowGroup>
        <MenuRow label="Alterar capa" icon="image" disabled={busy} onPress={() => void perform(() => updateBookCover(book))} />
        <MenuRow label="Remover cópia da nuvem" icon="trash-2" danger disabled={busy} onPress={remove} />
      </RowGroup>
    </>
  );
}

function LocalEditor({ sheet, busy, perform, onClose, remove, account }: EditorProps & {
  sheet: LocalSheet; remove: (selection: Parameters<typeof removeLocalSelection>[0], name: string) => void; account?: string;
}) {
  const [category, setCategory] = useState(sheet.kind === 'local' ? localCategory(sheet.book) : sheet.category);
  const [title, setTitle] = useState(sheet.kind === 'local' ? sheet.book.title ?? localTitle(sheet.book.name) : '');
  const [author, setAuthor] = useState(sheet.kind === 'local' ? sheet.book.author ?? '' : '');
  function saveCategory() {
    void perform(async () => {
      if (sheet.kind === 'local') await changeLocalCategory(sheet.book.uri, category);
      else await renameLocalCategory(sheet.category, category, account);
      onClose();
    });
  }
  return (
    <>
      {sheet.kind === 'local' && <>
        <Field label="Título" value={title} onChangeText={setTitle} maxLength={200} busy={busy} />
        <Field label="Autor" value={author} onChangeText={setAuthor} maxLength={160} busy={busy} />
        <LibraryButton label="Salvar informações" icon="check" disabled={busy || !title.trim()} onPress={() => void perform(async () => {
          await updateLocalInfo(sheet.book.uri, title, author);
          onClose();
        })} />
      </>}
      <Field label={sheet.kind === 'local' ? 'Categoria da obra' : 'Nome da categoria'} accessibilityLabel="Nome da categoria"
        value={category} onChangeText={setCategory} maxLength={100} busy={busy} />
      <LibraryButton label="Salvar categoria" icon="check" disabled={busy || !category.trim()} onPress={saveCategory} />
      <RowGroup>
        {sheet.kind === 'local' && (
          <>
            <MenuRow label="Escolher capa" icon="image" disabled={busy} onPress={() => void perform(async () => {
              await changeLocalCover(sheet.book.uri); onClose();
            })} />
            {!!sheet.book.customCover && <MenuRow label="Restaurar capa automática" icon="rotate-ccw" disabled={busy}
              onPress={() => void perform(async () => { await restoreLocalCover(sheet.book.uri); onClose(); })} />}
          </>
        )}
        <MenuRow label="Remover da estante" icon="book-minus" danger disabled={busy} onPress={() => {
          if (sheet.kind === 'local') remove({ uri: sheet.book.uri }, localTitle(sheet.book.name));
          else remove({ category: sheet.category }, sheet.category);
        }} />
      </RowGroup>
    </>
  );
}

function Field({ label, accessibilityLabel = label, value, onChangeText, maxLength, busy }: {
  label: string; accessibilityLabel?: string; value: string; onChangeText: (value: string) => void; maxLength: number; busy: boolean;
}) {
  const { colors } = useLibraryTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={s.field}>
      <Text style={[s.label, { color: colors.secondary }]}>{label}</Text>
      <TextInput accessibilityLabel={accessibilityLabel} value={value} onChangeText={onChangeText} maxLength={maxLength} editable={!busy}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} selectionColor={colors.accent}
        style={[s.input, { color: colors.text, backgroundColor: colors.inset, borderColor: focused ? colors.accent : colors.controlBorder }]} />
    </View>
  );
}

function RowGroup({ children }: PropsWithChildren) {
  const { colors } = useLibraryTheme();
  return <View style={[s.rows, { borderTopColor: colors.border }]}>{children}</View>;
}

function MenuRow({ label, icon, description, danger, disabled, onPress }: {
  label: string; icon: LibraryIcon; description?: string; danger?: boolean; disabled: boolean; onPress: () => void;
}) {
  const { colors } = useLibraryTheme();
  const color = danger ? colors.danger : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={description} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.inset }, disabled && s.disabled]}>
      <Lucide name={icon} color={danger ? colors.danger : colors.muted} size={19} accessible={false} />
      <View style={s.grow}>
        <Text style={[s.rowLabel, { color }]}>{label}</Text>
        {!!description && <Text style={[s.detail, { color: colors.muted }]}>{description}</Text>}
      </View>
      <Lucide name="chevron-right" color={colors.muted} size={16} accessible={false} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1, justifyContent: 'flex-end' },
  wideStage: { justifyContent: 'center', alignItems: 'center' },
  panel: { width: '100%', maxWidth: 560, maxHeight: '100%', alignSelf: 'center', paddingTop: 10, overflow: 'hidden' },
  handle: { width: 32, height: 3, borderRadius: 2, alignSelf: 'center', marginBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8 },
  cover: { width: 36, height: 52, borderRadius: 4 },
  titleBlock: { flex: 1, gap: 3 },
  heading: libraryType.section,
  detail: { fontSize: 13, lineHeight: 19 },
  scroll: { flexShrink: 1, flexGrow: 0 },
  content: { paddingHorizontal: 20, paddingTop: 9, paddingBottom: 6 },
  group: { gap: 16 },
  hidden: { display: 'none' },
  message: libraryType.body,
  confirmRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  confirmAction: { flexGrow: 1 },
  filterChoice: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 5, justifyContent: 'center', borderRadius: 8 },
  switchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  field: { gap: 7 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: libraryMetrics.radius.control, minHeight: 45, paddingHorizontal: 12, paddingVertical: 9, fontSize: 16 },
  rows: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 45, paddingVertical: 7, paddingHorizontal: 2 },
  rowLabel: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 5 },
  disabled: { opacity: 0.45 },
  grow: { flex: 1 },
});
