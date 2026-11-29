const assert = require('node:assert/strict');
const path = require('node:path');
const { Module } = require('node:module');
const { test } = require('node:test');
const { buildSync } = require('esbuild');
const { zipSync } = require('fflate');

function loadSource(file, dependencies = {}) {
  const filename = path.join(__dirname, '../src/lib', file);
  const { outputFiles } = buildSync({
    entryPoints: [filename], bundle: true, platform: 'node', packages: 'external', format: 'cjs', write: false,
  });
  const compiled = new Module(filename, module);
  compiled.require = (id) => dependencies[id] ?? require(id);
  compiled._compile(outputFiles[0].text, filename);
  return compiled.exports;
}

test('a barra cobre a primeira e a última página e limita a seleção', () => {
  const { pageAtFraction, pageFraction } = loadSource('pageNavigation.ts');
  assert.equal(pageAtFraction(0.6, 1), 1);
  assert.equal(pageAtFraction(-0.1, 2), 1);
  assert.equal(pageAtFraction(1.1, 2), 2);
  assert.equal(pageFraction(1, 1), 1);
  for (let page = 1; page <= 2_401; page += 1) {
    assert.equal(pageAtFraction(pageFraction(page, 2_401), 2_401), page);
  }
});

test('deslizamento e esmaecimento são independentes durante passos', () => {
  const { pageTransition } = loadSource('pageNavigation.ts');
  for (const slide of [false, true]) {
    for (const fade of [false, true]) {
      assert.deepEqual(pageTransition(42, 41, 'step', slide, fade), { direction: -1, slide, fade });
      assert.deepEqual(pageTransition(42, 43, 'step', slide, fade), { direction: 1, slide, fade });
    }
  }
  assert.deepEqual(pageTransition(1, 400, 'jump', true, true), { direction: 1, slide: false, fade: true });
  assert.deepEqual(pageTransition(0, 400, 'jump', true, true), { direction: 1, slide: false, fade: false });
});

test('saltos longos mantêm somente o destino, a página atual e a página da transição', () => {
  const { residentPages } = loadSource('pageNavigation.ts');
  assert.deepEqual(residentPages(0, 124, 0, 1, 1000), [124]);
  assert.deepEqual(residentPages(124, 124, 0, 1, 1000), [124, 125]);
  assert.deepEqual(residentPages(124, 124, 0, 1, 1000, true), [123, 124, 125]);
  assert.deepEqual(residentPages(124, 998, 123, 1, 1000), [123, 124, 998]);
  assert.deepEqual(residentPages(998, 998, 124, 1, 1000), [124, 998, 999]);
  assert.deepEqual(residentPages(1, 1, 0, -1, 1000), [1, 2]);
});

test('a grade cabe na janela útil em telas compactas, tablets e tela dividida', () => {
  const { responsiveLayout } = loadSource('responsiveLayout.ts');
  for (const width of [260, 320, 360, 580, 600, 720, 840, 1024, 1440, 1920]) {
    const { columns, cardWidth, cardGap, contentWidth, contentPadding, maxContentWidth } = responsiveLayout(width, 400);
    assert.ok(cardWidth >= 140);
    assert.ok(Math.abs(columns * cardWidth + (columns - 1) * cardGap - contentWidth) < 1e-6);
    assert.ok(contentWidth + contentPadding * 2 <= Math.min(width, maxContentWidth));
  }
  assert.equal(responsiveLayout(320, 900).columns, 2);
  assert.equal(responsiveLayout(600, 400).columns, 3);
  assert.equal(responsiveLayout(1280, 800).columns, 6);
});

test('CBZ indexa sem extrair, cancela uma leitura parcial e permite saltos e repetição', async () => {
  const files = new Map();
  const written = [];
  const closed = [];
  const mode = { ReadOnly: 'read', WriteOnly: 'write' };
  let afterRead;
  class File {
    constructor(...parts) { this.uri = parts.map((part) => part.uri ?? part).join('/'); }
    get size() { return files.get(this.uri)?.length ?? 0; }
    get exists() { return files.has(this.uri); }
    create() { files.set(this.uri, new Uint8Array()); }
    delete() { files.delete(this.uri); }
    open(operation) {
      const uri = this.uri;
      return {
        offset: 0,
        readBytes(length) {
          assert.equal(operation, mode.ReadOnly);
          const bytes = files.get(uri).slice(this.offset, this.offset + length);
          afterRead?.(length);
          return Promise.resolve(bytes);
        },
        writeBytesSync(bytes) {
          assert.equal(operation, mode.WriteOnly);
          files.set(uri, Uint8Array.from([...files.get(uri), ...bytes]));
          written.push(uri);
        },
        close() { closed.push(uri); },
      };
    }
  }
  const { indexComicZip } = loadSource('reader.ts', {
    'expo-file-system': { File, FileMode: mode },
    'react-native': { Image: { getSize: async () => ({ width: 200, height: 100 }) } },
    expo: { requireOptionalNativeModule: () => null },
  });
  const zipEntries = { '__MACOSX/000.png': new Uint8Array([1]), 'covers/.secret.png': new Uint8Array([1]) };
  for (let index = 1000; index > 0; index -= 1) {
    zipEntries[`page ${index}.png`] = index === 500 ? new Uint8Array(90_000) : new Uint8Array([index % 251]);
  }
  files.set('comic.cbz', zipSync(zipEntries, { level: 0 }));
  const comic = await indexComicZip('comic.cbz', { uri: 'pages' });
  assert.equal(comic.count, 1000);
  assert.equal(written.length, 0);
  const abort = new AbortController();
  afterRead = (length) => { if (length === 32 * 1024) abort.abort(); };
  await assert.rejects(comic.getPage(500, abort.signal), /cancelada/);
  afterRead = undefined;
  assert.equal(files.has('pages/500.png'), false);
  const signal = new AbortController().signal;
  const [last, first] = await Promise.all([comic.getPage(1000, signal), comic.getPage(1, signal)]);
  assert.equal(last.aspectRatio, 2);
  assert.equal(files.get(last.uri)[0], 1000 % 251);
  assert.equal(files.get(first.uri)[0], 1);
  assert.equal((await comic.getPage(500, signal)).uri, 'pages/500.png');
  const writesBeforeRepeat = written.length;
  assert.equal(await comic.getPage(1000, signal), last);
  assert.equal(written.length, writesBeforeRepeat);
  await comic.close();
  assert.ok(closed.includes('comic.cbz'));
  await assert.rejects(comic.getPage(2, signal), /cancelada/);
});
