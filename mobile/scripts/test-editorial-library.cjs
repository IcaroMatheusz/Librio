const assert = require('node:assert/strict');
const path = require('node:path');
const { Module } = require('node:module');
const { test } = require('node:test');
const { buildSync } = require('esbuild');

function memoryStorage() {
  const values = new Map();
  return {
    values,
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { values.set(key, value); },
    async getAllKeys() { return [...values.keys()]; },
    async multiGet(keys) { return keys.map((key) => [key, values.get(key) ?? null]); },
  };
}
function load(file, mocks = {}) {
  const filename = path.join(__dirname, '../src/lib', file);
  const { outputFiles } = buildSync({
    entryPoints: [filename], bundle: true, platform: 'node', packages: 'external',
    external: Object.keys(mocks).filter((id) => id.startsWith('.')), format: 'cjs', write: false,
  });
  const instance = new Module(filename, module);
  instance.paths = module.paths;
  instance.require = (id) => mocks[id] ?? require(id);
  instance._compile(outputFiles[0].text, filename);
  return instance.exports;
}

test('detecta edições por nome, integra uma edição remota e mantém obras independentes', () => {
  const { suggestSeries, seriesEvidence } = load('seriesSuggestions.ts');
  const local = ['001', '0', '9.5', '10'].map((number) => ({
    id: number, title: 'Absolute Flash #' + number, filename: 'Absolute Flash #' + number + '.cbz', format: 'cbz',
  }));
  const annual = { id: 'annual', title: 'Absolute Flash Annual 1', format: 'cbr' };
  const solo = { id: 'solo', title: 'Batman Ano Um', format: 'pdf' };
  const volume = { id: '3', title: 'Absolute Flash Edição 3', format: 'pdf' };
  const suggestions = suggestSeries([...local, annual, solo, volume], []);
  assert.equal(suggestions.length, 1);
  assert.deepEqual(suggestions[0].members.map(({ work }) => work), ['0', '001', '3', '9.5', '10', 'annual']);
  const group = { ...suggestions[0], id: 'flash', kind: 'series' };
  const cloud = { id: 'new-cloud-edition', title: 'Absolute Flash Issue #11', format: 'cbr' };
  assert.deepEqual(suggestSeries([...local, annual, volume, cloud], [group], new Set([cloud.id]))[0].members, [{ work: cloud.id, issue: '11' }]);
  assert.equal(suggestSeries([local[0]], []).length, 0);
  for (const marker of ['Capítulo', 'Chapter', 'Ch.', 'Vol.', 'Volume', 'Tomo']) {
    assert.equal(seriesEvidence({ id: marker, title: 'Saga ' + marker + ' 001', format: 'epub' }).issue, '001');
  }
});

test('reconhece edições numeradas só no fim do nome, com notas de digitalização', () => {
  const { suggestSeries, seriesEvidence } = load('seriesSuggestions.ts');
  const files = ['Guerra Secreta 001 (2004) (Digital).cbz', 'Guerra Secreta 002 [scan].cbz', 'Guerra_Secreta_03 de 05.cbr'];
  const [series] = suggestSeries(files.map((filename, index) => ({
    id: String(index), title: filename, filename, format: 'cbz',
  })), []);
  assert.equal(series.title, 'Guerra Secreta');
  assert.deepEqual(series.members.map(({ issue }) => issue), ['001', '002', '03']);
  assert.equal(seriesEvidence({ id: 'ano', title: 'Blade Runner 2049', format: 'pdf' }), undefined);
  assert.deepEqual(suggestSeries([{ id: 'livro', title: 'Fahrenheit 451', format: 'epub' }], []), []);
});

test('recusa colisões e diferencia reboots, editoras e traduções', () => {
  const { suggestSeries } = load('seriesSuggestions.ts');
  const issue = (id, number, metadata = {}) => ({
    id, title: 'Saga #' + number, format: 'cbz', metadata: { series: 'Saga', issue: number, ...metadata },
  });
  assert.deepEqual(suggestSeries([issue('a', '01'), issue('b', '1'), issue('c', '02')], []), []);
  assert.deepEqual(suggestSeries([issue('a', '01', { publisher: 'A' }), issue('c', '02', { publisher: 'B' })], []), []);
  assert.deepEqual(suggestSeries([issue('a', '01', { run: '2022' }), issue('c', '02', { run: '2025' })], []), []);
  assert.deepEqual(suggestSeries([issue('a', '01', { language: 'pt-BR' }), issue('c', '02', { language: 'en' })], []), []);
  assert.deepEqual(suggestSeries([{ id: 'a', title: 'Obra A', folder: 'Comics', format: 'cbr' }, { id: 'b', title: 'Obra B', folder: 'Comics', format: 'cbz' }], []), []);
});

test('bloqueia metadados contraditórios e não amplia uma série manual de conteúdo misto', () => {
  const { seriesEvidence, suggestSeries } = load('seriesSuggestions.ts');
  const onePiece = { id: 'one', title: 'One Piece #01', format: 'cbz' };
  const mars = { id: 'mars', title: 'Caçador de Marte #01', format: 'cbz' };
  const next = { id: 'next', title: 'One Piece #02', format: 'cbz' };
  assert.equal(seriesEvidence({ ...mars, metadata: { series: 'One Piece', issue: '1' } }), undefined);
  assert.equal(seriesEvidence({ ...mars, title: '01', filename: '01.cbz', folder: 'One Piece', metadata: { title: 'Caçador de Marte' } }), undefined);
  const manual = { id: 'manual', kind: 'series', title: 'One Piece', members: [{ work: 'one' }, { work: 'mars' }] };
  assert.deepEqual(suggestSeries([onePiece, mars, next], [manual], new Set(['next'])), []);
});

test('extrai metadados de ComicInfo e EPUB sem inferir informações ausentes', () => {
  const { comicMetadata, epubMetadata, pdfEditorial } = load('editorialMetadata.ts', {
    'expo-file-system': {}, './nativeMedia': {}, './zipBook': {},
  });
  assert.deepEqual(Object.fromEntries(Object.entries(comicMetadata('<ComicInfo><Title>Capítulo &amp; extra</Title><Series>Saga</Series><Number>0</Number><Volume>2023</Volume><Penciller>Artista</Penciller></ComicInfo>')).filter(([, value]) => value)), {
    title: 'Capítulo & extra', series: 'Saga', issue: '0', run: '2023', illustrator: 'Artista',
  });
  const epub = epubMetadata('<package><metadata><dc:title>Contos</dc:title><dc:creator>Autora</dc:creator><dc:language>pt-BR</dc:language><dc:identifier>urn:isbn:9781234567890</dc:identifier><meta id="s" property="belongs-to-collection">Coleção</meta><meta refines="#outro" property="group-position">99</meta><meta refines="#s" property="group-position">2.5</meta></metadata></package>');
  assert.deepEqual([epub.title, epub.author, epub.language, epub.isbn, epub.series, epub.issue], ['Contos', 'Autora', 'pt-BR', '9781234567890', 'Coleção', '2.5']);
  assert.equal(epubMetadata('<meta content="Série" name="calibre:series"/><meta name="calibre:series_index" content="2"/>').issue, '2');
  assert.equal(comicMetadata('<Year>2024</Year><Month>3</Month><Day>9</Day>').date, '2024-03-09');
  assert.equal(epubMetadata('<dc:date>2025-02-12T23:30</dc:date>').date, '2025-02-12');
  const pdf = pdfEditorial('5 0 obj\n<< /Title (Parte \\(II\\)) /Author <FEFF004A006F00E3006F> /CreationDate (D:20250110123000) >>\nendobj',
    'trailer << /Info 5 0 R >>\n%%EOF');
  assert.deepEqual([pdf.title, pdf.author, pdf.date], ['Parte (II)', 'João', '2025-01-10']);
  assert.equal(pdfEditorial('<x:xmpmeta><dc:title><rdf:Alt><rdf:li>Uma obra</rdf:li></rdf:Alt></dc:title></x:xmpmeta>', '').title, 'Uma obra');
});

test('consulta bibliográfica usa cache offline e aplica somente campos selecionados', async () => {
  const storage = memoryStorage();
  const { searchPublicCatalog, catalogReference, selectCatalogFields } = load('publicBibliography.ts', {
    '@react-native-async-storage/async-storage': storage,
  });
  const original = global.fetch;
  const hits = [];
  global.fetch = async (uri) => {
    hits.push(new URL(uri));
    return { ok: true, status: 200, json: async () => ({ docs: [
      { key: '/works/OL1W', title: 'Obra Pública', author_name: ['Nome de autora'], publisher: ['Outra editora'], cover_i: 41, first_publish_year: 2022 },
      { key: 'https://other.invalid', title: 'Entrada inválida' },
    ] }) };
  };
  try {
    const signal = new AbortController().signal;
    const [result] = await searchPublicCatalog('Obra Pública', signal);
    assert.equal(hits[0].origin, 'https://openlibrary.org');
    assert.equal(hits[0].searchParams.get('title'), 'Obra Pública');
    assert.equal(result.cover, 'https://covers.openlibrary.org/b/id/41-M.jpg?default=false');
    global.fetch = async () => { throw new Error('offline'); };
    assert.deepEqual(await searchPublicCatalog('Obra Pública', signal), [result]);
    assert.equal(hits.length, 1);
    assert.equal(catalogReference('https://other.invalid'), undefined);
    const chosen = selectCatalogFields({ title: 'Título próprio', publisher: 'Editora própria', year: '1990', date: '1990-03-01' },
      result, new Set(['author', 'year']));
    assert.deepEqual(chosen, { title: 'Título próprio', publisher: 'Editora própria', year: '2022', date: '2022',
      author: 'Nome de autora', reference: '/works/OL1W' });
  } finally { global.fetch = original; }
});

test('grava organização por conta, preserva múltiplos volumes e não altera checkpoints legados', async () => {
  const storage = memoryStorage();
  const { changeOrganization, readOrganization, saveCollection, workId, aggregateProgress } =
    load('organization.ts', { '@react-native-async-storage/async-storage': storage });
  const previousUri = 'content://library/original';
  const original = { uri: 'file:///old', sourceUri: previousUri };
  assert.equal(workId(original), workId({ ...original, uri: 'file:///new' }));
  assert.equal(workId({ ...original, catalogId: 'abc' }), 'device:abc');
  const legacyKey = 'librio:reader-progress:' + previousUri;
  await storage.setItem(legacyKey, '37');
  const member = { work: workId(original) };
  const add = (id, kind) => changeOrganization('a', (data) => saveCollection(data, { id, kind, title: id, members: [member] }));
  await Promise.all([add('s1', 'series'), add('v1', 'volume'), add('v2', 'volume'), add('s2', 'series')]);
  const organized = await readOrganization('a');
  assert.deepEqual(organized.groups.map(({ members }) => members.length), [0, 1, 1, 1]);
  assert.deepEqual((await readOrganization('b')).groups, []);
  assert.deepEqual((await readOrganization()).groups, []);
  assert.equal(await storage.getItem(legacyKey), '37');
  assert.equal(aggregateProgress([100, 25, 0, 75]), 50);
});

test('a estante oculta obras de volumes por padrão e só reapresenta quando o último vínculo acaba', async () => {
  const storage = memoryStorage();
  const { removeCollection } = load('organization.ts', { '@react-native-async-storage/async-storage': storage });
  const { indexCollections, shelfTiles } = load('shelfGrouping.ts', {
    '@react-native-async-storage/async-storage': storage,
    './editorialShelf': { editionLookup(entries) {
      return new Map(entries.flatMap((entry) => [[entry.key, entry], ...(entry.linked ? [['cloud:' + entry.book.id, entry]] : [])]));
    } },
  });
  const { defaultLibraryFilters: defaults } = load('libraryEntries.ts');
  const one = { key: 'a', title: 'Um arquivo', format: 'cbz', offline: true, checkpoint: { percent: 44 }, editorial: { category: 'Aventura' },
    linked: true, book: { id: 'cloud-a' } };
  const two = { ...one, key: 'b', title: 'Uma série', linked: false };
  const series = { id: 'series', kind: 'series', title: 'Série', members: [{ work: 'b' }] };
  const volume1 = { id: 'v1', kind: 'volume', title: 'Primeiro', members: [{ work: 'cloud:cloud-a' }, { work: 'b' }] };
  const volume2 = { id: 'v2', kind: 'volume', title: 'Segundo', members: [{ work: 'a' }] };
  const data = { version: 1, edits: { a: { category: 'Aventura' } }, groups: [series, volume1, volume2] };
  const result = (query = '', filters = defaults, grouped = true) => shelfTiles([one, two],
    indexCollections([one, two], data.groups, data.groups.filter(({ kind }) => kind === 'volume')), query, 'all', filters, grouped)
    .map(({ entry }) => entry.key).sort();
  assert.deepEqual(result(), ['series']);
  assert.deepEqual(result('', { ...defaults, showVolumeWorks: true }), ['a', 'b', 'series']);
  assert.deepEqual(result('Um arquivo'), ['a']);
  assert.deepEqual(result('', defaults, false), ['a', 'b']);
  removeCollection(data, 'v1', 'volume');
  assert.deepEqual(result(), ['series']);
  removeCollection(data, 'v2', 'volume');
  assert.deepEqual(result(), ['a', 'series']);
  assert.deepEqual(data.edits, { a: { category: 'Aventura' } });
  assert.equal(one.checkpoint.percent, 44);
  assert.deepEqual(data.groups, [series]);
});

test('enquadramento do banner cobre toda a moldura, com proporção preservada em celular e tablet', () => {
  const { bannerFrame, bannerGeometry } = load('bannerFraming.ts');
  assert.deepEqual(bannerFrame({ x: -1, y: 2, zoom: Infinity }), { x: 0, y: 1, zoom: 1 });
  for (const [width, height] of [[330, 220], [1024, 310], [568, 220]]) {
    for (const [artWidth, artHeight] of [[600, 1200], [1500, 600], [100, 100]]) {
      const geom = bannerGeometry(width, height, artWidth, artHeight, { x: 0.2, y: 0.9, zoom: 1.8 });
      assert.ok(Math.abs(geom.width / geom.height - artWidth / artHeight) < 1e-10);
      assert.ok(geom.left <= 0 && geom.top <= 0);
      assert.ok(geom.left + geom.width >= width && geom.top + geom.height >= height);
    }
  }
});

test('volumes preservam vínculos, buscam por nome e ordenam sem atribuir uma leitura a outro volume', async () => {
  const { findVolumes, mergeVolumeCollections, volumeCards, volumeLayout } = load('volumeShelf.ts');
  const storage = memoryStorage();
  const { readVolumeHistory, recordVolumeAccess } = load('readingHistory.ts', { '@react-native-async-storage/async-storage': storage });
  const { saveCollection } = load('organization.ts', { '@react-native-async-storage/async-storage': storage });
  const a = { id: 'alfa', kind: 'volume', title: 'Coleção Alfa', createdAt: 30,
    members: [{ work: 'a' }, { work: 'cloud:a' }, { work: 'b' }] };
  const b = { id: 'beta', kind: 'volume', title: 'Coleção Beta', createdAt: 10, members: [{ work: 'a' }] };
  const remote = [{ id: 'cloud', title: 'Nuvem', created_at: '2020-01-01T00:00:00Z', chapters: [
    { book_id: 'b', chapter_number: 2 }, { book_id: 'a', chapter_number: 1 },
  ] }];
  const shadow = { id: 'remote-volume:cloud', kind: 'volume', title: 'Nuvem editada', members: [{ work: 'b' }] };
  const group = mergeVolumeCollections([a, b, shadow], remote);
  assert.deepEqual(group.find(({ id }) => id === shadow.id).members, shadow.members);
  assert.equal(group.find(({ id }) => id === shadow.id).createdAt, Date.parse(remote[0].created_at));
  assert.deepEqual(mergeVolumeCollections([], remote)[0].members.map(({ work }) => work), ['cloud:a', 'cloud:b']);
  const repeated = { key: 'a', checkpoint: { percent: 80, lastReadAt: 60, context: { kind: 'volume', id: 'alfa' } } };
  const lookup = new Map([['a', repeated], ['cloud:a', repeated], ['b', { key: 'b', checkpoint: { percent: 0 } }]]);
  await Promise.all([recordVolumeAccess(undefined, 'beta', 90), recordVolumeAccess(undefined, 'beta', 30)]);
  assert.deepEqual(await readVolumeHistory('other'), {});
  const cards = volumeCards([a, b], lookup, await readVolumeHistory());
  assert.equal(cards[0].chapterCount, 2);
  assert.equal(cards[0].progress, 40);
  const ids = (query, sort) => findVolumes(cards, query, sort).map(({ collection }) => collection.id);
  assert.deepEqual(ids('COLECAO beta', 'name'), ['beta']);
  assert.deepEqual(ids('', 'name'), ['alfa', 'beta']);
  assert.deepEqual(ids('', 'created'), ['alfa', 'beta']);
  assert.deepEqual(ids('', 'recent'), ['beta', 'alfa']);
  assert.deepEqual(ids('', 'progress'), ['beta', 'alfa']);
  assert.equal(volumeCards([b], lookup, {})[0].readAt, 0);
  const model = { groups: [{ ...b, createdAt: undefined }] };
  saveCollection(model, model.groups[0]);
  assert.equal(model.groups[0].createdAt, undefined);
  saveCollection(model, { ...a, createdAt: undefined });
  assert.ok(model.groups[1].createdAt > 0);
  assert.deepEqual(volumeLayout(357, 12), { columns: 2, cardWidth: 172.5 });
  assert.deepEqual(volumeLayout(1094, 16), { columns: 4, cardWidth: 261.5 });
  assert.deepEqual(volumeLayout(292, 12), { columns: 1, cardWidth: 292 });
});

test('busca por número normaliza zeros iniciais e separa equivalências não confirmadas', () => {
  const { defaultLibraryFilters, filterLibrary, libraryCopies } = load('libraryEntries.ts');
  const local = { uri: 'file:///private', name: 'Absolute Flash #03.cbz', format: 'cbz', size: 24 };
  const cloud = { id: 'abc', user_id: 'owner', title: 'Absolute Flash #03', file_type: 'cbz', file_size: 24 };
  assert.equal(libraryCopies([local], [cloud], 'owner', false).length, 2);
  assert.equal(libraryCopies([{ ...local, cloud: { id: 'abc', userId: 'owner' } }], [cloud], 'owner', false).length, 1);
  const works = ['3', '30', '001'].map((key) => ({ key, title: 'Edição ' + key, format: 'cbz', offline: true, checkpoint: { percent: 0 } }));
  assert.deepEqual(filterLibrary(works, 'Absolute Flash #03', 'all', defaultLibraryFilters, () => ['Absolute Flash']).map(({ key }) => key), ['3']);
});

test('contabiliza somente páginas apresentadas e lidas, separa releituras e cessa em segundo plano', () => {
  const { createReadingActivity, idleLimit, summarizeActivity } = load('readingActivity.ts', { '@react-native-async-storage/async-storage': memoryStorage() });
  const at = new Date(2026, 10, 28, 12).getTime();
  const now = new Date(at);
  const snapshots = [];
  const create = (format, session, id) => createReadingActivity({ id, title: 'Saga', format }, session, (item) => snapshots.push(item));
  const comic = create('cbz', 'first', 'work-a');
  comic.activate(at);
  comic.show({ unit: 10, progress: 10 }, at);
  comic.tick(at + 4000);
  comic.show({ unit: 40, progress: 40 }, at + 5000);
  comic.show({ unit: 100, progress: 100, final: true }, at + 5050);
  comic.tick(at + 8050);
  comic.show({ unit: 10, progress: 10 }, at + 8050);
  comic.tick(at + 11_050);
  comic.pause(at + 12_000);
  comic.tick(at + idleLimit);
  const epub = create('epub', 'second', 'work-b');
  epub.activate(at + 15_000);
  epub.show({ unit: 999, progress: 100, final: true }, at + 15_000);
  epub.pause(at + 19_000);
  const result = summarizeActivity(snapshots, 'today', now);
  assert.equal(result.duration, 16_000);
  assert.equal(result.pages, 2);
  assert.equal(result.rereads, 1);
  assert.equal(result.books, 1);
  assert.equal(result.comics, 1);
  assert.equal(result.started, 2);
  assert.equal(result.current, 1);
  assert.equal(result.formats.length, 2);
});

test('leitura contextual conserva a ordem da série e do volume e mantém lacunas', async () => {
  const device = { catalogId: 'a', uri: 'file:///a', name: 'Saga #1.cbz', format: 'cbz' };
  const remote = { id: 'b', title: 'Saga #2', user_id: 'owner' };
  const targets = [{ local: device }, { book: remote }];
  const organization = { edits: {}, groups: [
    { id: 'series', kind: 'series', members: [{ work: 'device:a' }, { work: 'cloud:b' }] },
    { id: 'volume', kind: 'volume', members: [{ work: 'cloud:b' }, { work: 'device:a' }, { work: 'device:missing' }] },
  ] };
  const { contextChapters } = load('readerContext.ts', {
    './local': { localCategory: () => '' },
    './cloudShelf': { readCloudCatalog: async () => ({ books: [remote] }) },
    './editorialShelf': {
      entryIdentity: (copy, book) => copy ? 'device:' + copy.catalogId : 'cloud:' + book?.id,
      exactCopies: () => targets,
      readingTarget: (pair, guest, context) => ({ id: pair.book?.id ?? 'local', context: context.kind, contextId: context.id }),
    },
    './organization': { readOrganization: async () => organization },
  });
  const series = await contextChapters({ kind: 'series', id: 'series' }, [device], device, undefined, 'owner');
  assert.deepEqual(series, { index: 0, count: 2, previous: undefined, next: { id: 'b', context: 'series', contextId: 'series' } });
  const volume = await contextChapters({ kind: 'volume', id: 'volume' }, [device], device, undefined, 'owner');
  assert.equal(volume.previous.id, 'b');
  assert.equal(volume.next.id, 'unavailable');
  const vanished = await contextChapters({ kind: 'series', id: 'gone' }, [device], device, undefined, 'owner');
  assert.equal(vanished.index, -1);
  assert.equal(vanished.next, undefined);
});

test('divide atividade à meia-noite, limita inatividade e grava snapshots isolados e idempotentes', async () => {
  const storage = memoryStorage();
  const { createReadingActivity, listActivity, storeActivity, idleLimit, summarizeActivity } =
    load('readingActivity.ts', { '@react-native-async-storage/async-storage': storage });
  const start = new Date(2026, 10, 28, 23, 59, 52).getTime();
  const pending = [];
  const track = createReadingActivity({ id: 'work', title: 'Leitura', format: 'pdf' }, 'three', (event) => {
    pending.push(storeActivity(event, 'owner'), storeActivity(event, 'owner'));
  });
  track.activate(start);
  track.show({ unit: 1, progress: 10 }, start);
  for (let elapsed = 4000; elapsed <= idleLimit + 24_000; elapsed += 4000) track.tick(start + elapsed);
  track.pause(start + idleLimit + 25_000);
  await Promise.all(pending);
  const records = await listActivity('owner');
  assert.equal(records.length, 2);
  assert.deepEqual(await listActivity('other'), []);
  assert.deepEqual(await listActivity(), []);
  const summary = summarizeActivity(records, 'all', new Date(start + 20_000));
  assert.equal(summary.duration, idleLimit);
  assert.equal(summary.current, 2);
  assert.equal(summary.longest, 2);
  assert.equal(summary.pages, 1);
  assert.equal(summary.started, 1);
});

test('contrato da atualização Android reconhece o APK esperado e distingue versões', async () => {
  const storage = memoryStorage();
  const { isVersionNewer } = load('appVersion.ts');
  const { checkForAppUpdate, dismissAppUpdate } = load('updates.ts', { '@react-native-async-storage/async-storage': storage, 'expo-updates': { isEnabled: false } });
  const previous = global.fetch;
  try {
    const url = 'https://example.test/Librio-Android.apk';
    const response = { tag_name: 'v0.7.0', assets: [{ name: 'Librio-Android.apk', browser_download_url: url }] };
    global.fetch = async () => ({ ok: true, json: async () => response });
    assert.equal(isVersionNewer('v0.10.0', '0.9.2'), true);
    assert.deepEqual(await checkForAppUpdate('0.6.0'), { kind: 'apk', version: '0.7.0', downloadUrl: url });
    assert.equal(await checkForAppUpdate('0.7.0'), null);
    await dismissAppUpdate({ kind: 'apk', version: '0.7.0', downloadUrl: url });
    assert.equal(await checkForAppUpdate('0.6.0'), null);
    response.tag_name = 'v0.7.1';
    response.assets[0].name = 'Librio-Setup-0.7.1.exe';
    assert.equal(await checkForAppUpdate('0.6.0'), null);
    global.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(() => checkForAppUpdate('0.6.0'), /503/);
  } finally { global.fetch = previous; }
});

test('atualização sem APK vem primeiro e o APK cobre as demais situações', async () => {
  const storage = memoryStorage();
  const manifest = { extra: { expoClient: { version: '0.8.0' } } };
  let check = async () => ({ isAvailable: true, manifest });
  let fetched = 0;
  const updates = { isEnabled: true, checkForUpdateAsync: () => check(), fetchUpdateAsync: async () => { fetched += 1; return { isNew: true }; } };
  const { checkForAppUpdate, dismissAppUpdate } = load('updates.ts', { '@react-native-async-storage/async-storage': storage, 'expo-updates': updates });
  const previous = global.fetch;
  try {
    const url = 'https://example.test/Librio-Android.apk';
    const apk = { kind: 'apk', version: '0.8.0', downloadUrl: url };
    let requests = 0;
    global.fetch = async () => { requests += 1; return { ok: true, json: async () => ({ tag_name: 'v0.8.0', assets: [{ name: 'Librio-Android.apk', browser_download_url: url }] }) }; };

    const ready = await checkForAppUpdate('0.7.0');
    assert.deepEqual(ready, { kind: 'ready', version: '0.8.0' });
    assert.equal(fetched, 1);
    assert.equal(requests, 0);

    // O APK recém-instalado encontra a atualização da própria versão e a ignora.
    assert.equal(await checkForAppUpdate('0.8.0'), null);
    assert.equal(fetched, 1);

    // Adiar a atualização pronta não esconde o APK da mesma versão.
    await dismissAppUpdate(ready);
    check = async () => ({ isAvailable: false });
    assert.deepEqual(await checkForAppUpdate('0.7.0'), apk);
    check = async () => { throw new Error('offline'); };
    assert.deepEqual(await checkForAppUpdate('0.7.0'), apk);
  } finally { global.fetch = previous; }
});
