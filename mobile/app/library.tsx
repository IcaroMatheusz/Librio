import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Lucide } from '@react-native-vector-icons/lucide';
import { ActivityIndicator, FlatList, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Constants from 'expo-constants';
import type { Directory, File } from 'expo-file-system';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useResponsiveLayout } from '../src/components/atoms';
import { FormScrollView } from '../src/components/FormScrollView';
import { LibraryMasthead, LibraryBookCard, ReadingCard } from '../src/components/LibraryBooks';
import { LibrarySheets, useLibraryFeedback, type LibrarySheet } from '../src/components/LibrarySheets';
import { LibraryButton, LibraryIconButton, libraryType, useLibraryTheme } from '../src/design/libraryTheme';
import { getCloudStorage, getProfile, type StorageInfo } from '../src/lib/account';
import { getBookCoverUrl, pickAndUploadBook, uploadBook } from '../src/lib/library';
import {
  getLocalFile, importLocalFiles, importLocalFolder, linkLocalCopy, localCategory, localFolder, localProgressKey, localTitle,
  readRememberedLocalFiles, saveOfflineCover, storeOfflineCloudCopy,
} from '../src/lib/local';
import RarExtractor from '../src/components/RarExtractor';
import { generateLocalCover, getLocalCover } from '../src/lib/localCovers';
import { checkForAppUpdate, dismissAppUpdate, type AppUpdate } from '../src/lib/updates';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Book, LocalBook } from '../src/lib/types';
import { compareChapterTitles } from '../src/lib/chapterNavigation';
import { cloudProgressKey, hideFromResume, readCheckpoints, recordReading, type Checkpoint } from '../src/lib/readingHistory';
import { downloadCloudBook, flushCloudPosition, readCloudCatalog, readSyncPreference,
  refreshCloudCatalog, retryCloudProgress, saveSyncPreference } from '../src/lib/cloudShelf';
import { getShelfUserId } from '../src/lib/supabase';
import { defaultLibraryFilters, filterLibrary, hasCloudLink, hasReadingPosition, latestCheckpoint, libraryCopies, readingStatus,
  type LibraryEntry, type LibraryFilters, type ReadingFilter } from '../src/lib/libraryEntries';

type Row = { key: string; entries: LibraryEntry[] };
type PendingRar = { file: File; folder: Directory; done: (uri?: string) => void };
const readingFilters: { value: ReadingFilter; label: string }[] = [
  { value: 'all', label: 'Todas' }, { value: 'reading', label: 'Lendo' },
  { value: 'completed', label: 'Concluídas' }, { value: 'unstarted', label: 'Não iniciadas' },
];

export default function Library() {

  const { colors } = useLibraryTheme();
  const reducedMotion = useReducedMotion();
  const [sheet, setSheet] = useState<LibrarySheet | null>(null);
  const { notify, notice, dismissNotice } = useLibraryFeedback();
  const { offline, settings } = useLocalSearchParams<{ offline?: string; settings?: string }>();
  const guest = offline === '1';
  const { cardWidth, contentWidth, columns, contentPadding, cardGap, maxContentWidth, isTablet, height } = useResponsiveLayout();
  const [books, setBooks] = useState<Book[]>([]);
  const [userId, setUserId] = useState<string>();
  const visibleSheet = sheet ?? (settings === 'storage' && userId ? { kind: 'storage' } as const : null);
  const [local, setLocal] = useState<LocalBook[]>([]);
  const [covers, setCovers] = useState<Record<string, string | null>>({});
  const [progress, setProgress] = useState<Record<string, Checkpoint>>({});
  const [history, setHistory] = useState<Record<string, Checkpoint>>({});
  const [avatar, setAvatar] = useState<string | null>(null);
  const [quotaLoaded, setQuotaLoaded] = useState(false);
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [syncProgress, setSyncProgress] = useState(true);
  const [localCovers, setLocalCovers] = useState<Record<string, string>>({});
  const [pendingRar, setPendingRar] = useState<PendingRar | null>(null);
  const [query, setQuery] = useState('');
  const [reading, setReading] = useState<ReadingFilter>('all');
  const [filters, setFilters] = useState(defaultLibraryFilters);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [localLoaded, setLocalLoaded] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudError, setCloudError] = useState(false);
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const checkedUpdate = useRef(false);
  const operation = useRef(false);
  const loadRequest = useRef(0);
  const historyRevision = useRef(0);
  const dismissedAt = useRef(new Map<string, number>());
  const dismissing = useRef(new Set<string>());
  const resumeRail = useRef<ComponentRef<typeof ScrollView>>(null);
  const resumeOffset = useRef(0);
  const resumeViewport = useRef(0);

  const load = useCallback(async () => {
    const request = ++loadRequest.current;
    const current = () => request === loadRequest.current;
    const revision = historyRevision.current;
    async function loadHistory(keys: string[]) {
      const saved = await readCheckpoints(keys).catch((): Record<string, Checkpoint> => ({}));
      if (!current()) return;
      setHistory((previous) => {
        const next = { ...previous };
        for (const [key, checkpoint] of Object.entries(saved)) {
          if ((dismissedAt.current.get(key) ?? 0) <= revision) next[key] = checkpoint;
        }
        return next;
      });
    }
    const account = guest ? undefined : await getShelfUserId();
    if (!current()) return;
    setUserId(account);
    const loadLocal = readRememberedLocalFiles(account).then(async (items) => {
      await loadHistory(items.map(localProgressKey));
      if (current()) setLocal(items);
    }).catch(() => {
      if (current()) notify('Estante local indisponível', 'Não foi possível carregar a lista de arquivos importados.');
    }).finally(() => { if (current()) setLocalLoaded(true); });

    if (!account) {
      setBooks([]); setProgress({}); setCovers({}); setAvatar(null); setCloudLoaded(true);
      await loadLocal;
      return;
    }

    const loadCloud = (async () => {
      const cached = await readCloudCatalog(account);
      const sync = await readSyncPreference(account);
      const display = async (catalog: typeof cached) => {
        await loadHistory(catalog.books.map((book) => cloudProgressKey(book.id)));
        if (current()) {
          setSyncProgress(sync);
          setBooks(catalog.books);
          setProgress(catalog.progress);
          if (catalog.books.length) setCloudLoaded(true);
        }
      };
      await display(cached);
      const fresh = await refreshCloudCatalog(account);
      if (!current()) return;
      await display(fresh);
      if (current()) setCloudError(false);
      if (sync && fresh.progressFresh) void retryCloudProgress(fresh).catch(() => {});
      const covers: Record<string, string | null> = {};
      for (let start = 0; start < fresh.books.length && current(); start += 24) {
        const batch = await Promise.all(fresh.books.slice(start, start + 24).map(async (book) =>
          [book.id, await getBookCoverUrl(book).catch(() => null)] as const));
        Object.assign(covers, Object.fromEntries(batch));
        if (current()) setCovers((previous) => ({ ...previous, ...Object.fromEntries(batch) }));
      }
      if (current()) setCovers(covers);
    })().catch(() => { if (current()) setCloudError(true); }).finally(() => { if (current()) setCloudLoaded(true); });

    await Promise.all([
      loadLocal,
      loadCloud,
      getProfile().then(({ avatarUrl }) => { if (current()) setAvatar(avatarUrl); }).catch(() => {}),
    ]);
  }, [guest, notify]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { loadRequest.current += 1; };
  }, [load]));

  useFocusEffect(useCallback(() => {
    const decoder = new AbortController();
    const available: Record<string, string> = {};
    const pending = local.filter((book) => {
      try {
        const cover = getLocalCover(book);
        if (cover) available[book.uri] = cover;
        return !cover && !!getLocalFile(book);
      } catch { return false; }
    });
    setLocalCovers(available);
    const rarFallback = (file: File, folder: Directory, signal: AbortSignal) => new Promise<string | undefined>((resolve) => {
      if (signal.aborted || Platform.OS === 'web') { resolve(undefined); return; }
      const abort = () => finish();
      const finish = (uri?: string) => {
        signal.removeEventListener('abort', abort);
        setPendingRar((previous) => previous?.folder === folder ? null : previous);
        resolve(uri);
      };
      signal.addEventListener('abort', abort, { once: true });
      setPendingRar({ file, folder, done: finish });
    });
    void (async () => {
      for (const book of pending) {
        if (decoder.signal.aborted) return;
        const uri = await generateLocalCover(book, decoder.signal, rarFallback).catch(() => undefined);
        if (uri && !decoder.signal.aborted) setLocalCovers((previous) => ({ ...previous, [book.uri]: uri }));
      }
    })();
    return () => decoder.abort();
  }, [local]));

  useFocusEffect(useCallback(() => {
    if (checkedUpdate.current || Platform.OS !== 'android') return;
    let active = true;
    void checkForAppUpdate(Constants.expoConfig?.version ?? '0.0.0')
      .then((candidate) => {
        if (active) { checkedUpdate.current = true; setUpdate(candidate); }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []));

  async function perform(action: () => Promise<unknown>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try {
      await action();
      await load();
    } catch (error) {
      notify('Não foi possível concluir', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function importBooks(fromFolder: boolean) {
    await perform(async () => {
      const result = await (fromFolder ? importLocalFolder() : importLocalFiles());
      if (!result) return;
      const { imported, skipped, duplicates, unavailable } = result;
      const report = [
        imported === 1 ? '1 obra disponível offline' : `${imported} obras adicionadas para leitura offline`,
        duplicates ? `${duplicates} já no acervo` : '',
        skipped ? `${skipped} com formato incompatível` : '',
        unavailable ? `${unavailable} que não puderam ser copiadas` : '',
      ].filter(Boolean);
      notify(unavailable ? 'Confira o resultado da importação' : 'Importação concluída', report.join('. ') + '.', unavailable ? undefined : 'success');
    });
  }

  function closeUpdate() {
    if (update) void dismissAppUpdate(update.version).catch(() => {});
    setUpdate(null);
  }

  const visibleLocal = useMemo(() => local.filter((copy) => !copy.cloud?.downloaded || (!guest && copy.cloud.userId === userId)), [guest, local, userId]);
  const copies = useMemo(() => libraryCopies(visibleLocal, guest ? [] : books.filter((book) => book.user_id === userId), userId)
    .filter(({ book, local: copy }) => book || !copy?.copyRemoved)
    .map((entry) => ({ ...entry, offline: !!entry.local && !!getLocalFile(entry.local) })), [books, guest, userId, visibleLocal]);
  const entries = useMemo<LibraryEntry[]>(() => copies.map(({ book, local: copy, offline }) => {
    const localPosition = copy && history[localProgressKey(copy)];
    const cloudPosition = book && history[cloudProgressKey(book.id)];
    const remotePosition = book && syncProgress ? progress[book.id] : undefined;
    const linked = hasCloudLink(copy, book);
    const separate = !!book && !!copy && !linked && offline;
    const checkpoint = separate && hasReadingPosition(localPosition) ? localPosition : latestCheckpoint(cloudPosition, localPosition, remotePosition);
    return {
      key: book ? `cloud:${book.id}` : `local:${copy ? localProgressKey(copy) : ''}`,
      title: copy?.title ?? book?.title ?? localTitle(copy?.name ?? ''),
      format: copy?.format ?? book?.file_type ?? '',
      detail: (copy?.title ? copy.author ?? book?.author : book?.author || copy?.author) || undefined,
      category: copy ? localCategory(copy) : undefined,
      cover: (copy?.customCover && localCovers[copy.uri]) || (book && covers[book.id]) ||
        (copy && localCovers[copy.uri]) || undefined,
      local: copy, book, offline, linked, checkpoint: {
        ...checkpoint, hidden: cloudPosition?.hidden || localPosition?.hidden,
        volumeId: checkpoint.volumeId ?? cloudPosition?.volumeId ?? localPosition?.volumeId,
      },
    };
  }), [copies, covers, history, localCovers, progress, syncProgress]);
  const filtered = useMemo(() => filterLibrary(entries, query, reading, filters), [entries, filters, query, reading]);
  const folders = new Map<string, { name: string; count: number }>();
  const categories = new Set<string>();
  for (const book of visibleLocal) {
    const category = localCategory(book);
    if (category) categories.add(category);
    const folder = localFolder(book);
    if (folder) folders.set(folder.uri, { name: folder.name, count: (folders.get(folder.uri)?.count ?? 0) + 1 });
  }
  const rows: Row[] = [];
  for (let i = 0; i < filtered.length; i += columns) rows.push({ key: filtered[i].key, entries: filtered.slice(i, i + columns) });
  const resume = entries.filter(({ checkpoint }) => !checkpoint.hidden && readingStatus(checkpoint) === 'reading')
    .sort((a, b) => (b.checkpoint.lastReadAt ?? 0) - (a.checkpoint.lastReadAt ?? 0) || compareChapterTitles(a.title, b.title));
  const resumeWidth = isTablet && resume.length > 1
    ? Math.min(420, (contentWidth - 10) / 2)
    : Math.max(1, Math.min(420, contentWidth - (resume.length > 1 ? 20 : 0)));

  async function removeResume(entry: LibraryEntry) {
    if (dismissing.current.has(entry.key)) return;
    dismissing.current.add(entry.key);
    const keys = [entry.local && localProgressKey(entry.local), entry.book && cloudProgressKey(entry.book.id)]
      .filter((key): key is string => !!key);
    const revision = ++historyRevision.current;
    for (const key of keys) dismissedAt.current.set(key, revision);
    setHistory((previous) => ({ ...previous, ...Object.fromEntries(keys.map((key) =>
      [key, { ...(previous[key] ?? { percent: 0 }), hidden: true }])) }));
    try {
      await Promise.all(keys.map(hideFromResume));
    } catch {
      await load();
      notify('Não foi possível remover', 'Tente novamente para tirar esta obra de “Continuar lendo”.');
    } finally {
      dismissing.current.delete(entry.key);
    }
  }

  function read(entry: LibraryEntry, fromResume = false, remote = false) {
    setSheet(null);
    router.push({ pathname: '/reader/[id]', params: {
      id: entry.book?.id ?? 'local', uri: remote ? undefined : entry.local?.sourceUri ?? entry.local?.uri,
      volume: entry.book && fromResume ? entry.checkpoint.volumeId : undefined,
      offline: guest ? '1' : undefined,
      remote: remote ? '1' : undefined,
    } });
  }

  useEffect(() => {
    if (visibleSheet?.kind !== 'storage') return;
    let active = true;
    void getCloudStorage().then((quota) => { if (active) setStorage(quota); }).catch(() => {
      if (active) setStorage(null);
    }).finally(() => { if (active) setQuotaLoaded(true); });
    return () => { active = false; };
  }, [visibleSheet?.kind, userId]);

  function closeSheet() {
    setSheet(null);
    if (settings === 'storage') router.setParams({ settings: '' });
  }

  function changeSync(value: boolean) {
    if (!userId) return;
    void perform(async () => { await saveSyncPreference(userId, value); setSyncProgress(value); });
  }

  function applyFilters(value: LibraryFilters) {
    setFilters(value);
    closeSheet();
  }

  async function uploadCopy(entry: LibraryEntry) {
    if (!userId || !entry.local || entry.book) return;
    const file = getLocalFile(entry.local);
    if (!file) throw new Error('A cópia local está indisponível.');
    const book = await uploadBook(file, { title: entry.title, author: entry.detail, format: entry.local.format, mimeType: entry.local.mimeType, userId });
    await linkLocalCopy(entry.local, book);
    const saved = { ...entry.checkpoint, pendingCloud: syncProgress && !!entry.checkpoint.lastReadAt };
    await recordReading(cloudProgressKey(book.id), saved);
    if (saved.pendingCloud) void flushCloudPosition(book, saved).catch(() => {});
    setSheet(null);
  }

  async function pinCopy(entry: LibraryEntry) {
    if (!entry.book || entry.offline || entry.book.user_id !== userId) return;
    const copy = await storeOfflineCloudCopy(entry.book, await downloadCloudBook(entry.book), entry.local);
    if (!copy) throw new Error('A cópia não apareceu na estante.');
    if (entry.checkpoint.lastReadAt || entry.checkpoint.percent) {
      await recordReading(localProgressKey(copy), { ...entry.checkpoint, pendingCloud: false });
    }
    if (entry.book.cover_url && !copy.customCover) {
      try {
        const cover = await getBookCoverUrl(entry.book);
        if (cover) await saveOfflineCover(copy, cover);
      } catch { /* The indexed copy can still generate a cover locally. */ }
    }
    setSheet(null);
  }

  const advanced = Object.keys(defaultLibraryFilters).some((key) => {
    const filter = key as keyof LibraryFilters;
    return filters[filter] !== defaultLibraryFilters[filter];
  });
  const searching = !!query.trim() || reading !== 'all' || advanced;
  const loading = !localLoaded || (!guest && !cloudLoaded && !entries.length);

  return (
    <SafeAreaView style={[s.flex, { backgroundColor: colors.background }]}>
      {pendingRar && <RarExtractor key={pendingRar.folder.uri} file={pendingRar.file} directory={pendingRar.folder} coverOnly
        onStatus={() => {}} onComplete={(pages) => pendingRar.done(pages[0]?.uri)} onError={() => pendingRar.done()} />}
      <FlatList
        renderScrollComponent={props => <FormScrollView {...props} />}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        contentContainerStyle={[s.list, { paddingHorizontal: contentPadding, maxWidth: maxContentWidth }]}
        data={rows}
        keyExtractor={(entry) => entry.key}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.accent} colors={[colors.accent]} onRefresh={() => {
          setRefreshing(true);
          void load().finally(() => setRefreshing(false));
        }} />}
        ListHeaderComponent={
          <View style={s.header}>
            <View style={s.toolbar}>
              <View style={s.wordmark} accessible accessibilityLabel="Librio">
                <Lucide name="book-open" size={22} color={colors.accent} accessible={false} />
                <Text style={[s.logo, { color: colors.text }]}>Librio<Text style={{ color: colors.accent }}>.</Text></Text>
              </View>
              <View style={s.tools}>
                {!guest && <LibraryButton label="Volumes" icon="library-big" variant="quiet" onPress={() => router.push('/volumes')} />}
                <LibraryIconButton icon="settings-2" label="Preferências de leitura" onPress={() => setSheet({ kind: 'preferences' })} />
                {guest ? <LibraryButton label="Entrar" variant="secondary" onPress={() => router.replace('/')} /> :
                  <Pressable accessibilityRole="button" accessibilityLabel="Meu perfil" style={s.avatarButton} onPress={() => router.push('/profile')}>
                    <View style={[s.avatar, { backgroundColor: colors.surface, borderColor: colors.controlBorder }]}>
                      {avatar ? <Image source={{ uri: avatar }} style={s.photo} /> : <Lucide name="user-round" size={18} color={colors.secondary} />}
                    </View>
                  </Pressable>}
              </View>
            </View>
            <LibraryMasthead count={entries.length} loading={loading} tablet={isTablet && height >= 500} />
            {resume.length > 0 && (
              <View style={s.group}>
                <Text accessibilityRole="header" style={[libraryType.section, { color: colors.text }]}>Continuar lendo</Text>
                <ScrollView ref={resumeRail} horizontal showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.rail} scrollEventThrottle={16}
                  onLayout={({ nativeEvent }) => { resumeViewport.current = nativeEvent.layout.width; }}
                  onScroll={({ nativeEvent }) => { resumeOffset.current = nativeEvent.contentOffset.x; }}
                  onContentSizeChange={(contentWidth) => {
                    if (!resumeViewport.current) return;
                    const maxOffset = Math.max(0, contentWidth - resumeViewport.current);
                    if (resumeOffset.current > maxOffset) {
                      resumeOffset.current = maxOffset;
                      resumeRail.current?.scrollTo({ x: maxOffset, animated: false });
                    }
                  }}>
                  {resume.map((entry) => <ReadingCard key={entry.key} book={entry} percent={entry.checkpoint.percent}
                    width={resumeWidth} read={() => read(entry, true)} dismiss={() => void removeResume(entry)} />)}
                </ScrollView>
              </View>
            )}
            <View style={s.group}>
              <View style={s.sectionRow}>
                <Text accessibilityRole="header" style={[s.flex, libraryType.section, { color: colors.text }]}>Meu acervo</Text>
                <LibraryButton label="Adicionar obra" icon="plus" disabled={busy} onPress={() => setSheet({ kind: 'add' })} />
              </View>
              <View style={[s.search, isTablet && s.wideSearch, { backgroundColor: colors.surface, borderColor: colors.controlBorder }]}>
                <Lucide name="search" color={colors.muted} size={17} accessible={false} />
                <TextInput accessibilityLabel="Buscar na estante" placeholder="Buscar por título ou autor"
                  placeholderTextColor={colors.muted} selectionColor={colors.accent} underlineColorAndroid="transparent"
                  style={[s.input, { color: colors.text }]} value={query} onChangeText={setQuery} returnKeyType="search" />
                {!!query && <LibraryIconButton icon="x" label="Limpar busca" onPress={() => setQuery('')} />}
                <LibraryIconButton icon="sliders-horizontal" label={advanced ? 'Filtros avançados, ativos' : 'Filtros avançados'}
                  color={advanced ? colors.accent : colors.secondary} onPress={() => setSheet({ kind: 'filters' })} />
              </View>
              <View accessibilityRole="tablist" accessibilityLabel="Estado da leitura" style={s.tabs}>
                {readingFilters.map(({ value, label }) => {
                  const selected = reading === value;
                  return <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected }}
                    onPress={() => setReading(value)} style={[s.tab, { backgroundColor: selected ? colors.accentSoft : colors.surface }]}>
                    <Text style={[libraryType.caption, { color: selected ? colors.accent : colors.secondary }]}>{label}</Text>
                  </Pressable>;
                })}
              </View>
              {advanced && <View style={s.activeFilters}>
                <Text style={[libraryType.caption, { color: colors.muted }]}>{filters.category || 'Filtros avançados aplicados'}</Text>
                <Pressable accessibilityRole="button" onPress={() => setFilters(defaultLibraryFilters)} style={s.clearFilters}>
                  <Text style={[libraryType.label, { color: colors.accent }]}>Limpar filtros</Text>
                </Pressable>
              </View>}
            </View>
          </View>
        }
        ListEmptyComponent={loading ? (
          <View style={s.group}>
            <ActivityIndicator accessibilityLabel="Carregando a estante" color={colors.accent} />
            <View style={[s.grid, { gap: cardGap }]}>{Array.from({ length: columns }, (_, index) => (
              <View key={index} style={{ width: cardWidth, aspectRatio: 2 / 3, borderRadius: 8, backgroundColor: colors.inset }} />
            ))}</View>
          </View>
        ) : <View style={[s.empty, { backgroundColor: colors.surface }]}>
          <Lucide name={searching ? 'search' : 'book-open'} color={colors.accent} size={26} />
          <Text style={[libraryType.section, { color: colors.text }]}>{searching ? 'Nenhum resultado' : 'Estante vazia'}</Text>
          <Text style={[libraryType.body, s.centerText, { color: colors.secondary }]}>{searching ? 'Tente outro termo ou ajuste os filtros.' : cloudError && userId
            ? 'Adicione um arquivo para ler offline. Quando se conectar, puxe para atualizar a estante.'
            : 'Adicione um PDF, EPUB, CBR ou CBZ para começar.'}</Text>
        </View>}
        renderItem={({ item: row }) => (
          <Animated.View entering={reducedMotion ? undefined : FadeIn.duration(150)} style={[s.grid, { gap: cardGap }]}>
            {row.entries.map(entry => <LibraryBookCard key={entry.key} book={entry} width={cardWidth} progress={entry.checkpoint.percent}
              read={() => read(entry)} edit={() => setSheet({ kind: 'work', entry })} />)}
          </Animated.View>
        )}
      />
      <LibrarySheets sheet={visibleSheet} onClose={closeSheet} onOpen={setSheet} folders={folders}
        cover={visibleSheet?.kind === 'cloud' ? covers[visibleSheet.book.id] : visibleSheet?.kind === 'local' ? localCovers[visibleSheet.book.uri] : undefined}
        account={guest ? undefined : userId} filters={filters} categories={[...categories].sort(compareChapterTitles)} onFilter={applyFilters}
        storage={storage} quotaLoaded={quotaLoaded} syncProgress={syncProgress} onChangeSync={changeSync}
        onStorage={() => { setQuotaLoaded(false); setSheet({ kind: 'storage' }); }}
        onManageCopies={(location) => { setQuery(''); setReading('all'); applyFilters({ ...defaultLibraryFilters, location }); }}
        onImport={(folder) => { setSheet(null); void importBooks(folder); }}
        onCloudAdd={() => { setSheet(null); if (userId && !guest) void perform(() => pickAndUploadBook(userId)); else router.replace('/'); }}
        onRead={(entry, remote) => read(entry, true, remote)} onVolume={(book) => { setSheet(null); router.push({ pathname: '/volumes', params: { book: book.id } }); }}
        onUpload={(entry) => void perform(() => uploadCopy(entry))} onPin={(entry) => void perform(() => pinCopy(entry))}
        update={update} onDismissUpdate={closeUpdate} onDownloaded={() => setUpdate(null)} busy={busy}
        perform={perform} notice={notice} notify={notify} dismissNotice={dismissNotice} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  list: { width: '100%', alignSelf: 'center', paddingTop: 4, paddingBottom: 32 },
  header: { gap: 15, paddingBottom: 14 },
  toolbar: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  logo: { fontSize: 24, fontWeight: '900', letterSpacing: -1 },
  tools: { flexDirection: 'row', alignItems: 'center' },
  avatarButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
  group: { gap: 9 },
  rail: { gap: 10 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 8 },
  activeFilters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  clearFilters: { minHeight: 44, justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  wideSearch: { width: '100%', maxWidth: 540, alignSelf: 'flex-start' },
  input: { flex: 1, minHeight: 44, fontSize: 15, paddingRight: 8 },
  grid: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  empty: { alignItems: 'center', gap: 8, padding: 22, borderRadius: 12 },
  centerText: { textAlign: 'center', maxWidth: 420 },
});
