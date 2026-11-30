// Exercise the production import/index logic with deterministic Android provider results.
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { Module } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const { outputFiles } = buildSync({
  entryPoints: [path.join(__dirname, '../src/lib/local.ts')], bundle: true, platform: 'node',
  packages: 'external', format: 'cjs', write: false,
});

test('seleção SAF, índice offline, duplicatas, categorias e progresso', async () => {
  const storage = new Map();
  const files = new Map();
  const folders = new Map();
  let picked;
  let directoryUri;
  const reads = [];
  class Entry {
    constructor(...parts) { this.uri = parts.map(p => p.uri ?? p).join('/'); }
    get exists() { return files.has(this.uri); }
    get size() { return files.get(this.uri) ?? 0; }
    get name() { return this.uri.split('/').pop(); }
    create() {}
    delete() { files.delete(this.uri); }
    copy(target) { files.set(target.uri, this.size); }
  }
  class Directory extends Entry {
    get name() { return decodeURIComponent(super.name).split(/[:/]/).pop(); }
    list() { return folders.get(this.uri) ?? []; }
  }
  const dependencies = {
    '@react-native-async-storage/async-storage': {
      getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value),
    },
    'expo-document-picker': { getDocumentAsync: async options => {
      assert.equal(options.copyToCacheDirectory, false);
      assert.equal(options.multiple, true);
      if (picked instanceof Error) throw picked;
      return picked;
    } },
    'expo-file-system': { File: Entry, Directory, Paths: { document: 'file:///private' } },
    'expo-file-system/legacy': { StorageAccessFramework: {
      requestDirectoryPermissionsAsync: async () => ({ granted: !!directoryUri, directoryUri }),
    } }, 'react-native': { Platform: { OS: 'android' } },
    expo: { requireOptionalNativeModule: () => ({ copyDocument: async (uri, target) => {
      reads.push(uri);
      if (!files.has(uri)) throw Error('access denied');
      files.set(target, files.get(uri));
    } }) },
  };
  function restart() {
    const m = new Module('local');
    m.require = key => dependencies[key];
    m._compile(outputFiles[0].text, 'local.cjs');
    return m.exports;
  }
  let lib = restart();
  const asset = (id, name, mimeType, size) => {
    const uri = 'content://provider/document/' + id;
    files.set(uri, size);
    return { uri, name, mimeType, size };
  };
  const pdf = asset(1, 'Manual', 'application/pdf', 620);
  picked = { assets: [pdf] };
  assert.equal((await lib.importLocalFiles()).imported, 1);
  picked = { assets: [pdf, asset(2, 'HQ.CBR', 'application/octet-stream', 230e6),
    asset(3, 'HQ.CBZ', 'application/zip', 100), asset(4, 'Livro.epub', '', 150),
    asset(5, 'Arquivo.zip', 'application/zip', 51), asset(6, 'Ausente.pdf', '', 132)] };
  files.delete(picked.assets[5].uri);
  assert.deepEqual(await lib.importLocalFiles(), { imported: 3, duplicates: 1, skipped: 1, unavailable: 1 });
  assert.equal(reads.filter(uri => uri === pdf.uri).length, 1);
  lib = restart();
  const books = await lib.readRememberedLocalFiles();
  assert.deepEqual(books.map(b => b.format), ['pdf', 'cbr', 'cbz', 'epub']);
  assert.equal(lib.localCategory(books[1]), '');
  assert.equal(lib.localChapters(books, books[1]).count, 1);
  const key = lib.localProgressKey(books[0]);
  await lib.changeLocalCategory(books[0].uri, 'Pesquisa');
  await lib.removeLocalSelection({ uri: books[0].uri });
  picked = { assets: [pdf] };
  assert.equal((await lib.importLocalFiles()).imported, 1);
  const restored = (await lib.readRememberedLocalFiles())[0];
  assert.equal(restored.category, 'Pesquisa');
  assert.equal(key, lib.localProgressKey(restored));
  picked = { canceled: true };
  assert.equal(await lib.importLocalFiles(), null);
  picked = Error('provider failure');
  await assert.rejects(lib.importLocalFiles(), /provider failure/);

  directoryUri = 'content://provider/tree/primary%3AColecao';
  const folder = new Directory(directoryUri, 'document/primary%3AColecao%2FSerie');
  const chapter2 = new Entry(directoryUri, 'document/primary%3AColecao%2FSerie', '2.cbz');
  const chapter10 = new Entry(directoryUri, 'document/primary%3AColecao%2FSerie', '10.cbz');
  files.set(chapter2.uri, 80);
  files.set(chapter10.uri, 90);
  folders.set(directoryUri, [folder]);
  folders.set(folder.uri, [chapter10, chapter2]);
  assert.equal((await lib.importLocalFolder()).imported, 2);
  const withFolder = await lib.readRememberedLocalFiles();
  const firstChapter = withFolder.find((entry) => entry.name === '2.cbz');
  assert.equal(lib.localFolder(firstChapter).uri, directoryUri);
  assert.equal(lib.localChapters(withFolder, firstChapter).next.name, '10.cbz');

  const cloud = { id: 'remote-1', user_id: 'account-a', title: 'Quadrinho', author: '', file_type: 'CBZ' };
  const file = new Entry('file:///download.cbz');
  files.set(file.uri, 15);
  const cached = await lib.storeOfflineCloudCopy(cloud, file);
  assert.ok(lib.getLocalFile(cached));
  assert.equal((await lib.readRememberedLocalFiles('account-b')).some((item) => item.cloud?.id === cloud.id), false);
  assert.equal((await lib.readRememberedLocalFiles()).some((item) => item.cloud?.id === cloud.id), false);
  lib = restart();
  const fromRestart = (await lib.readRememberedLocalFiles('account-a')).find((item) => item.cloud?.id === cloud.id);
  assert.ok(lib.getLocalFile(fromRestart));
  await lib.removeManagedLocalCopy(fromRestart, cloud);
  const removed = (await lib.readRememberedLocalFiles('account-a')).find((item) => item.cloud?.id === cloud.id);
  assert.equal(lib.getLocalFile(removed), null);
  assert.equal(files.get(file.uri), 15);
  const downloadedAgain = await lib.storeOfflineCloudCopy(cloud, file, removed);
  assert.ok(lib.getLocalFile(downloadedAgain));
  assert.equal(lib.localProgressKey(downloadedAgain), lib.localProgressKey(cached));

  const batch = Array.from({ length: 12 }, (_, index) => asset('batch-' + index, 'Edição ' + index + '.pdf', '', 32));
  picked = { assets: batch };
  const controller = new AbortController();
  const progress = [];
  const partial = await lib.importLocalFiles({
    signal: controller.signal,
    onProgress(event) { progress.push(event.processed); if (event.processed === 8) controller.abort(); },
  });
  assert.deepEqual(progress, [0, 8]);
  assert.equal(partial.imported, 8);
  assert.equal(partial.identities.length, 8);
  assert.equal(partial.cancelled, true);
  lib = restart();
  const rest = await lib.importLocalFiles({ signal: new AbortController().signal });
  assert.equal(rest.duplicates, 8);
  assert.equal(rest.imported, 4);
  const before = (await lib.readRememberedLocalFiles()).find((book) => book.sourceUri === batch[0].uri);
  await lib.retireLocalWork(before);
  assert.equal(files.get(batch[0].uri), 32);
  assert.equal(files.has(before.uri), false);
  picked = { assets: [batch[0]] };
  assert.equal((await lib.importLocalFiles({})).identities[0], 'device:' + before.catalogId);
});
