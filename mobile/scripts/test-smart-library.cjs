const assert = require('node:assert/strict');
const path = require('node:path');
const { Module } = require('node:module');
const { test } = require('node:test');
const { buildSync } = require('esbuild');

function load(file, mocks = {}) {
  const filename = path.join(__dirname, '../src/lib', file);
  const { outputFiles } = buildSync({
    entryPoints: [filename], bundle: true, platform: 'node', packages: 'external',
    external: Object.keys(mocks).filter((id) => id.startsWith('.')), format: 'cjs', write: false,
  });
  const instance = new Module(filename, module);
  instance.require = (id) => mocks[id] ?? require(id);
  instance._compile(outputFiles[0].text, filename);
  return instance.exports;
}

const device = { uri: 'file:///book', name: 'Ação 2.PDF', size: 100, format: 'pdf', category: 'Série' };
const cloud = { id: 'cloud-2', user_id: 'reader', title: '  ação   2 ', file_type: 'PDF', file_size: 100, author: 'Autor' };

test('reúne cópias de origem distinta e preserva IDs, vínculos e ambiguidades', () => {
  const { libraryCopies } = load('libraryEntries.ts');
  assert.deepEqual(libraryCopies([device], [], undefined), [{ local: device, book: undefined }]);
  assert.deepEqual(libraryCopies([], [cloud], 'reader'), [{ local: undefined, book: cloud }]);
  assert.deepEqual(libraryCopies([device], [cloud], 'reader'), [{ local: device, book: cloud }]);
  assert.equal(libraryCopies([device], [{ ...cloud, file_size: 101 }], 'reader').length, 2);
  assert.equal(libraryCopies([device], [{ ...cloud, file_size: 0 }], 'reader').length, 2);
  assert.equal(libraryCopies([device, { ...device, uri: 'file:///other' }], [cloud], 'reader').length, 3);
  assert.equal(libraryCopies([device], [cloud, { ...cloud, id: 'specific-edition' }], 'reader').length, 3);
  const linked = { ...device, copyRemoved: true, cloud: { id: cloud.id, userId: 'reader' } };
  const renamed = { ...cloud, title: 'Um título diferente' };
  assert.deepEqual(libraryCopies([linked], [renamed], 'reader'), [{ local: linked, book: renamed }]);
  assert.equal(libraryCopies([linked], [renamed], 'another-reader').length, 2);
});

test('busca sem acentos e combina estado de leitura, disponibilidade, categoria e formato', () => {
  const { defaultLibraryFilters: defaults, filterLibrary, latestCheckpoint, readingStatus } = load('libraryEntries.ts');
  const rereading = { percent: 5, page: 2, lastReadAt: 200, volumeId: 'volume' };
  assert.equal(latestCheckpoint({ percent: 100, lastReadAt: 100 }, rereading), rereading);
  assert.equal(readingStatus({ percent: 0, lastReadAt: 100 }), 'reading');
  const items = [
    { key: 'a', title: 'Ação 2', format: 'pdf', offline: true, local: device, book: cloud, category: 'Série', checkpoint: rereading },
    { key: 'b', title: 'Ação 10', detail: 'Autora', format: 'PDF', offline: false, book: cloud, checkpoint: { percent: 100, lastReadAt: 150 } },
    { key: 'c', title: 'Quadrinho', format: 'cbr', offline: true, checkpoint: { percent: 0 } },
  ];
  const filtered = (query, status, filters = {}) => filterLibrary(items, query, status, { ...defaults, ...filters }).map(({ key }) => key);
  assert.deepEqual(filtered('ACAO', 'all', { sort: 'title' }), ['a', 'b']);
  assert.deepEqual(filtered('autor 2', 'reading', { location: 'both', offline: true, format: 'pdf', category: 'Série' }), ['a']);
  assert.deepEqual(filtered('', 'completed', { location: 'cloud' }), ['b']);
  assert.deepEqual(filtered('', 'unstarted', { location: 'local' }), ['c']);
  assert.deepEqual(filtered('', 'all', { sort: 'progress' }), ['b', 'a', 'c']);
});

test('abertura por capítulo ou estante mantém a cópia local e os IDs do volume', async () => {
  const signals = [];
  const linked = { ...device, cloud: { id: cloud.id, userId: 'reader', downloaded: true } };
  const { resolveLibraryReading } = load('libraryAccess.ts', {
    '@react-native-async-storage/async-storage': {},
    './supabase': { getShelfUserId: async () => 'reader' },
    './local': {
      readRememberedLocalFiles: async (user) => user === 'reader' ? [linked] : [device],
      getLocalFile: () => ({ uri: 'local' }),
    },
    './cloudShelf': {
      readCloudCatalog: async () => ({ books: [cloud], progress: { [cloud.id]: { percent: 17 } } }),
      getCloudShelfBook: async (account, id) => { signals.push([account, id]); throw Error('offline'); },
    },
  });
  const viaVolume = await resolveLibraryReading({ id: cloud.id, volume: 'volume' });
  assert.equal(viaVolume.localBook, linked);
  assert.equal(viaVolume.book, cloud);
  assert.equal(viaVolume.cloudCheckpoint.percent, 17);
  assert.equal((await resolveLibraryReading({ id: cloud.id, remote: '1' })).localBook, undefined);
  assert.equal((await resolveLibraryReading({ id: 'local', uri: device.uri, offline: '1' })).book, undefined);
  assert.deepEqual(signals, []);
});

test('a obra local selecionada mantém a identidade, mesmo com escapes no URI e uma leitura recente na nuvem', async () => {
  const onePiece = { ...device, name: 'One Piece.pdf', catalogId: 'one-piece', sourceUri: 'content://provider/document/primary%3Abooks%2FOne%20Piece.pdf' };
  const next = { ...device, name: 'One Piece 2.pdf', uri: 'file:///next', catalogId: 'one-piece-2' };
  const { resolveLibraryReading } = load('libraryAccess.ts', {
    '@react-native-async-storage/async-storage': {},
    './supabase': { getShelfUserId: async () => 'reader' },
    './local': { readRememberedLocalFiles: async () => [onePiece, next], getLocalFile: () => ({ uri: 'available' }) },
    './cloudShelf': {
      readCloudCatalog: async () => ({ books: [cloud], progress: { [cloud.id]: { percent: 83 } } }),
    },
  });
  const current = await resolveLibraryReading({ id: 'local', localKey: 'device:one-piece' });
  assert.equal(current.localBook, onePiece);
  assert.equal(current.cloudCheckpoint, undefined);
  assert.equal((await resolveLibraryReading({ id: 'local', localKey: 'device:one-piece-2' })).localBook, next);
  const legacy = await resolveLibraryReading({ id: 'local', uri: decodeURIComponent(onePiece.sourceUri) });
  assert.equal(legacy.localBook, onePiece);
  for (const target of [{}, { uri: 'content://provider/document/missing' }, { localKey: 'device:missing', uri: onePiece.sourceUri }]) {
    const missing = await resolveLibraryReading({ id: 'local', ...target });
    assert.equal(missing.localBook, undefined);
    assert.equal(missing.book, undefined);
    assert.equal(missing.cloudCheckpoint, undefined);
  }
});

test('rota antiga ambígua e obra remota incorreta não reaproveitam a cópia de outra obra', async () => {
  const first = { ...device, sourceUri: 'content://provider/document/Cap%2520itulo.pdf' };
  const second = { ...device, uri: 'file:///other', sourceUri: 'content://provider/document/Cap%20itulo.pdf' };
  const requests = [];
  const { resolveLibraryReading } = load('libraryAccess.ts', {
    '@react-native-async-storage/async-storage': {},
    './supabase': { getShelfUserId: async () => 'reader' },
    './local': { readRememberedLocalFiles: async () => [first, second], getLocalFile: () => ({ uri: 'available' }) },
    './cloudShelf': {
      readCloudCatalog: async () => ({ books: [], progress: {} }),
      getCloudShelfBook: async (user, id) => { requests.push([user, id]); return cloud; },
    },
  });
  assert.equal((await resolveLibraryReading({ id: 'local', uri: second.sourceUri })).localBook, undefined);
  const fetched = await resolveLibraryReading({ id: cloud.id, uri: second.sourceUri });
  assert.equal(fetched.localBook, undefined);
  assert.equal(fetched.book, cloud);
  const offline = await resolveLibraryReading({ id: cloud.id, uri: second.sourceUri, offline: '1' });
  assert.equal(offline.localBook, undefined);
  assert.equal(offline.book, undefined);
  assert.deepEqual(requests, [['reader', cloud.id]]);
});

test('mantém metadados e ordem do volume por conta e reenvia somente progresso pendente', async () => {
  const values = new Map();
  const saves = [];
  const storage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    multiGet: async (keys) => keys.map((key) => [key, values.get(key) ?? null]),
    multiSet: async (pairs) => { for (const [key, value] of pairs) values.set(key, value); },
  };
  const lib = load('cloudShelf.ts', {
    '@react-native-async-storage/async-storage': storage,
    'expo-file-system': {},
    './library': { saveBookProgress: async (...args) => { saves.push(args); } },
    './supabase': { requireSupabase: () => { throw Error('offline'); } },
  });
  values.set('librio:cloud-catalog:v1:reader', JSON.stringify({ books: [cloud, { ...cloud, user_id: 'other' }], progress: {} }));
  assert.deepEqual((await lib.readCloudCatalog('reader')).books, [cloud]);
  assert.deepEqual((await lib.readCloudCatalog('other')).books, []);
  await lib.saveVolumeCatalog('reader', [{ id: 'volume', title: 'Série', author: '',
    chapters: [{ book_id: 'cloud-2', chapter_number: 1, title: '2' }, { book_id: 'cloud-10', chapter_number: 2, title: '10' }] }]);
  assert.deepEqual(await lib.cloudVolumeOrder('reader', 'volume'), ['cloud-2', 'cloud-10']);
  assert.deepEqual(await lib.cachedVolumeOrder('other', 'volume'), []);

  const key = 'librio:cloud-progress:cloud-2';
  const checkpoint = { percent: 14, page: 22, pendingCloud: true, lastReadAt: 200 };
  values.set(key, JSON.stringify(checkpoint));
  await lib.saveSyncPreference('reader', false);
  await lib.retryCloudProgress({ books: [cloud], progress: {} });
  assert.deepEqual(saves, []);
  await lib.saveSyncPreference('reader', true);
  await lib.retryCloudProgress({ books: [cloud], progress: {} });
  assert.deepEqual(saves, [['cloud-2', 14, 200, 'reader']]);
  assert.equal(JSON.parse(values.get(key)).page, 22);
  assert.equal(JSON.parse(values.get(key)).pendingCloud, false);
  values.set(key, JSON.stringify(checkpoint));
  await lib.retryCloudProgress({ books: [cloud], progress: { [cloud.id]: { percent: 32, lastReadAt: 400 } } });
  assert.equal(saves.length, 1);
  assert.equal(JSON.parse(values.get(key)).pendingCloud, false);
});

test('exclusão remota limita a operação ao volume possuído e rejeita o cache antigo', async () => {
  const saved = new Map();
  const calls = [];
  let account = 'reader';
  let refused = false;
  const query = {
    delete() { calls.push(['delete']); return this; },
    eq(field, value) { calls.push([field, value]); return this; },
    select(field) { calls.push(['select', field]); return this; },
    maybeSingle: async () => refused ? { error: { code: '23503' } } : { data: { id: 'volume' } },
  };
  const lib = load('cloudShelf.ts', {
    '@react-native-async-storage/async-storage': {
      getItem: async (key) => saved.get(key), setItem: async (key, value) => { saved.set(key, value); },
      multiSet: async (pairs) => { for (const [key, value] of pairs) saved.set(key, value); },
    },
    'expo-file-system': {}, './library': {},
    './supabase': { requireSupabase: () => ({
      auth: { getUser: async () => ({ data: { user: { id: account } } }) },
      from: (name) => { calls.push(['table', name]); return query; },
    }) },
  });
  const snapshot = [{ id: 'volume', title: 'Volume', chapters: [{ book_id: 'chapter' }] }];
  await lib.saveVolumeCatalog('reader', snapshot);
  refused = true;
  await assert.rejects(() => lib.deleteCloudVolume('reader', 'volume'), /continua na sua conta/);
  assert.deepEqual(await lib.cachedVolumeOrder('reader', 'volume'), ['chapter']);
  refused = false;
  calls.length = 0;
  await lib.deleteCloudVolume('reader', 'volume');
  assert.deepEqual(calls, [['table', 'book_volumes'], ['delete'], ['id', 'volume'], ['user_id', 'reader'], ['select', 'id']]);
  await lib.saveVolumeCatalog('reader', snapshot);
  assert.deepEqual(await lib.readVolumeCatalog('reader'), []);
  assert.deepEqual(await lib.cachedVolumeOrder('reader', 'volume'), []);
  account = 'other';
  await assert.rejects(() => lib.deleteCloudVolume('reader', 'volume'), /Entre na sua conta/);
});

test('sessão offline usa a última conta somente em erro transitório e cessa ao sair', async () => {
  const values = new Map();
  let emit;
  let result = { data: { session: { user: { id: 'reader' } } }, error: null };
  const previousUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://fixture.invalid';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'fixture';
  try {
    const { getShelfUserId } = load('supabase.ts', {
      'react-native-url-polyfill/auto': {},
      '@react-native-async-storage/async-storage': {
        getItem: async (key) => values.get(key) ?? null,
        setItem: async (key, value) => { values.set(key, value); },
        removeItem: async (key) => { values.delete(key); },
      },
      '@supabase/supabase-js': {
        isAuthRetryableFetchError: (error) => error?.name === 'AuthRetryableFetchError',
        createClient: () => ({ auth: {
          onAuthStateChange: (callback) => { emit = callback; },
          getSession: async () => result,
        } }),
      },
    });
    emit('SIGNED_IN', result.data.session);
    assert.equal(await getShelfUserId(), 'reader');
    result = { data: { session: null }, error: { name: 'AuthRetryableFetchError' } };
    assert.equal(await getShelfUserId(), 'reader');
    result = { data: { session: null }, error: { name: 'AuthApiError' } };
    assert.equal(await getShelfUserId(), undefined);
    emit('SIGNED_OUT', null);
    result = { data: { session: null }, error: { name: 'AuthRetryableFetchError' } };
    assert.equal(await getShelfUserId(), undefined);
  } finally {
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    else process.env.EXPO_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = previousKey;
  }
});

test('inicialização aguarda sessão recuperada, distingue expiração e nunca reabre conta após logout', async () => {
  const priorUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const priorKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://fixture.invalid';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'fixture';
  const make = (stored) => {
    let emit;
    let settle;
    let checked = 0;
    let cached = stored;
    const session = load('supabase.ts', {
      'react-native-url-polyfill/auto': {},
      '@react-native-async-storage/async-storage': {
        getItem: async () => cached, setItem: async (_, value) => { cached = value; }, removeItem: async () => { cached = null; },
      },
      '@supabase/supabase-js': {
        isAuthRetryableFetchError: (error) => error?.name === 'AuthRetryableFetchError',
        createClient: () => ({ auth: {
          onAuthStateChange: (callback) => { emit = callback; },
          getSession: () => { checked += 1; return new Promise((resolve) => { settle = resolve; }); },
        } }),
      },
    });
    return { ...session, checked: () => checked, finish: (result) => settle(result), logout: () => emit('SIGNED_OUT') };
  };
  try {
    const online = make(null);
    const going = online.initializeShelfSession();
    assert.equal(online.getShelfSession().status, 'loading');
    assert.equal(going, online.initializeShelfSession());
    assert.equal(online.checked(), 1);
    online.finish({ data: { session: { user: { id: 'reader' } } } });
    await going;
    assert.deepEqual(online.getShelfSession(), { status: 'account', userId: 'reader', offline: false });

    for (const [error, cached, expected] of [
      [{ name: 'AuthRetryableFetchError' }, 'offline-reader', { status: 'account', userId: 'offline-reader', offline: true }],
      [{ name: 'AuthApiError', code: 'refresh_token_not_found' }, 'expired-reader', { status: 'guest' }],
      [null, null, { status: 'guest' }],
    ]) {
      const client = make(cached);
      const result = client.initializeShelfSession();
      client.finish({ data: { session: null }, error });
      await result;
      assert.deepEqual(client.getShelfSession(), expected);
    }
    const race = make('reader');
    const pending = race.initializeShelfSession();
    race.logout();
    race.finish({ data: { session: { user: { id: 'reader' } } } });
    await pending;
    assert.deepEqual(race.getShelfSession(), { status: 'guest' });
  } finally {
    if (priorUrl === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_URL; else process.env.EXPO_PUBLIC_SUPABASE_URL = priorUrl;
    if (priorKey === undefined) delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY; else process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = priorKey;
  }
});
