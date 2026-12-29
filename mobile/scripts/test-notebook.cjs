const assert = require('node:assert/strict');
const path = require('node:path');
const { Module } = require('node:module');
const { test } = require('node:test');
const { buildSync } = require('esbuild');

function load(file, storage) {
  const filename = path.join(__dirname, '../src/lib', file);
  const { outputFiles } = buildSync({ entryPoints: [filename], bundle: true, platform: 'node', packages: 'external', format: 'cjs', write: false });
  const instance = new Module(filename, module);
  instance.paths = module.paths;
  instance.require = (id) => id === '@react-native-async-storage/async-storage' ? { __esModule: true, default: storage } : require(id);
  instance._compile(outputFiles[0].text, filename);
  return instance.exports;
}
function memory(entries = []) {
  const values = new Map(entries);
  return { values, async getItem(key) { return values.get(key) ?? null; }, async setItem(key, value) { values.set(key, value); } };
}
const words = (text) => text.split(' ').map((item) => ({ text: item, node: { parentElement: null }, offset: 0 }));

test('banner recusa imagem menor que o card e limita o zoom aos pixels da imagem', () => {
  const { bannerFits, bannerMaxZoom, bannerScale } = load('bannerFraming.ts');
  assert.equal(bannerFits(1900, 400), true);
  assert.equal(bannerFits(1051, 304), false);
  assert.equal(bannerFits(3000, 399), false);
  assert.equal(bannerMaxZoom(1700, 400), 1);
  assert.equal(bannerMaxZoom(3400, 1200), 2);
  assert.equal(bannerMaxZoom(20000, 9000), 2.6);
  assert.equal(bannerMaxZoom(0, 0), 1);
  // Uma imagem em pé não encolhe abaixo da largura do card.
  assert.equal(Math.round(2000 * bannerScale(2000, 6000, 2600)), 1700);
  assert.equal(Math.round(5200 * bannerScale(5200, 2000, 2600)), 2600);
  assert.equal(bannerScale(1800, 500, 2600), 1);
});

test('banners do AniList aceitam só imagens do próprio serviço', () => {
  const { parseMangaBanners, mangaSearchTitle } = load('mangaBanners.ts');
  const ok = 'https://s4.anilist.co/file/anilistcdn/media/manga/banner/1-abc.jpg';
  const media = [{ id: 1, title: { romaji: 'Manga', english: null }, bannerImage: ok }, { id: 2, title: { romaji: 'Sem' }, bannerImage: null },
    { id: 3, title: { romaji: 'Fora' }, bannerImage: 'https://example.com/a.jpg' }];
  assert.deepEqual(parseMangaBanners({ data: { Page: { media } } }), [{ id: 1, title: 'Manga', image: ok, page: 'https://anilist.co/manga/1' }]);
  assert.throws(() => parseMangaBanners({ errors: [] }));
  assert.equal(mangaSearchTitle('JoJo no Kimyo na Boken Arco 8 v01 (JoJolion)'), 'JoJo no Kimyo na Boken Arco 8');
  assert.equal(mangaSearchTitle('Gachiakuta'), 'Gachiakuta');
  assert.equal(mangaSearchTitle('Berserk Vol. 12 [scan]'), 'Berserk');
  assert.equal(mangaSearchTitle('Vagabond #03'), 'Vagabond');
});

test('o mesmo trecho soma grifo, nota e frase, e some quando não sobra nada', () => {
  const { emptyNotebook, putMark } = load('notebook.ts', memory());
  const place = { section: 2, word: 10, count: 3 };
  let book = putMark(emptyNotebook, { id: 'a', place, quote: 'um dois três', color: 'gold' }, 1);
  book = putMark(book, { id: 'b', place: { ...place }, quote: 'um dois três', note: '  ideia ' }, 2);
  assert.equal(book.marks.length, 1);
  assert.deepEqual([book.marks[0].id, book.marks[0].color, book.marks[0].note, book.marks[0].createdAt, book.marks[0].updatedAt], ['a', 'gold', 'ideia', 1, 2]);
  book = putMark(book, { id: 'c', place: { section: 0, word: 4, count: 1 }, quote: 'x', sentence: true }, 3);
  assert.deepEqual(book.marks.map(({ id }) => id), ['c', 'a']);
  book = putMark(book, { id: 'a', place, quote: 'um dois três', color: undefined, note: '' }, 4);
  assert.deepEqual(book.marks.map(({ id }) => id), ['c']);
  assert.equal(emptyNotebook.marks.length, 0);
});

test('personagens e mapas são editados no lugar e validados', () => {
  const { emptyNotebook, putCharacter, putMap, removeFrom, splitAliases } = load('notebook.ts', memory());
  let book = putCharacter(emptyNotebook, { id: 'm', name: ' Montgomery ', aliases: splitAliases('Corta-Ossos, Montgomery; Doutor'), about: '' }, 1);
  book = putCharacter(book, { id: 'a', name: 'Aelin', aliases: [] }, 2);
  assert.deepEqual(book.characters.map(({ name }) => name), ['Aelin', 'Montgomery']);
  assert.deepEqual(book.characters[1].aliases, ['Corta-Ossos', 'Doutor']);
  book = putCharacter(book, { id: 'm', name: 'Montgomery', aliases: [], avatar: 'art:1' }, 3);
  assert.deepEqual([book.characters[1].createdAt, book.characters[1].avatar], [1, 'art:1']);
  assert.throws(() => putCharacter(book, { id: 'z', name: '  ', aliases: [] }));
  book = putMap(book, { id: 'x', title: '', image: 'art:2', from: 'Página 3' }, 4);
  assert.equal(book.maps[0].title, 'Mapa');
  assert.equal(removeFrom(book, 'maps', 'x').maps.length, 0);
});

test('gravações simultâneas não se perdem e cada conta e obra tem seu caderno', async () => {
  const storage = memory();
  const { changeNotebook, readNotebook, putMark, watchNotebook } = load('notebook.ts', storage);
  let seen = 0;
  const stop = watchNotebook(undefined, 'device:1', () => { seen += 1; });
  await Promise.all([0, 1, 2, 3].map((word) => changeNotebook(undefined, 'device:1', (book) =>
    putMark(book, { id: 'm' + word, place: { section: 0, word, count: 1 }, quote: 'q', color: 'blue' }))));
  assert.equal((await readNotebook(undefined, 'device:1')).marks.length, 4);
  assert.equal((await readNotebook('conta', 'device:1')).marks.length, 0);
  assert.equal((await readNotebook(undefined, 'device:2')).marks.length, 0);
  assert.equal(seen, 4);
  stop();
});

test('um caderno de versão futura não é regravado; itens inválidos são ignorados', async () => {
  const future = JSON.stringify({ version: 2, marks: [{}] });
  const storage = memory([['librio:notebook:v1:device:w', future]]);
  const { changeNotebook, parseNotebook } = load('notebook.ts', storage);
  await assert.rejects(changeNotebook(undefined, 'w', (book) => book), /versão mais nova/);
  assert.equal(storage.values.get('librio:notebook:v1:device:w'), future);
  const parsed = parseNotebook(JSON.stringify({ version: 1, marks: [{ id: 'a', quote: 'x' }, null], characters: [{ id: 'b', name: 'B' }] }));
  assert.deepEqual([parsed.marks, parsed.characters[0].aliases, parsed.maps], [[], [], []]);
});

test('o trecho é reencontrado no lugar, na ocorrência mais próxima ou não é marcado', () => {
  const { locateQuote } = load('textTools.ts');
  const text = words('o gato viu o rato e o gato fugiu do rato');
  assert.deepEqual(locateQuote(text, { word: 1, count: 2 }, 'gato viu'), { word: 1, count: 2 });
  assert.deepEqual(locateQuote(text, { word: 6, count: 1 }, 'gato'), { word: 7, count: 1 });
  assert.deepEqual(locateQuote(text, { word: 90, count: 2 }, 'o rato'), { word: 3, count: 2 });
  assert.equal(locateQuote(text, { word: 0, count: 1 }, 'cachorro'), undefined);
  // A capitular separada conta como outra palavra em um dos leitores.
  assert.deepEqual(locateQuote(words('C aminhei muito'), { word: 0, count: 2 }, 'Caminhei muito'), { word: 0, count: 3 });
});

test('nomes de personagens pedem maiúscula e preferem o nome mais longo', () => {
  const { findNames } = load('textTools.ts');
  const people = [{ id: 'r', name: 'Rosa', aliases: ['Rosa Maria'] }, { id: 'm', name: 'Montgomery', aliases: ['corta-ossos'] }];
  const text = words('A rosa de Rosa Maria, disse “Montgomery”. Rosa e Corta-Ossos saíram.');
  assert.deepEqual(findNames(text, people), [{ word: 3, count: 2, id: 'r' }, { word: 6, count: 1, id: 'm' }, { word: 7, count: 1, id: 'r' }, { word: 9, count: 1, id: 'm' }]);
  assert.deepEqual(findNames(text, []), []);
});

test('a frase para na pontuação e não em abreviações', () => {
  const { sentenceAround } = load('textTools.ts');
  const text = words('Foi embora. O Dr. Moreau sorriu para mim. Depois, silêncio.');
  assert.deepEqual(sentenceAround(text, 4, 1), { word: 2, count: 6 });
  assert.deepEqual(sentenceAround(text, 0, 1), { word: 0, count: 2 });
  assert.deepEqual(sentenceAround(text, 9, 1), { word: 8, count: 2 });
});

const page = (title, extract, content = '') => ({ query: { pages: [{ title, extract, revisions: [{ slots: { main: { content } } }] }] } });
const coelho = page('coelho', `<h1 data-x=""><span><span lang="pt">Português</span></span></h1><h2>Substantivo</h2>
<p><b>co.<u>e</u>.lho</b>, <i>masculino</i>\n</p><ol><li>(<span>zoologia</span>) mamífero herbívoro
<ul><li><i>Pelo menos 30 <b>coelhos</b> foram encontrados.</i></li><li>Outro</li></ul></li>
<li>no jogo do bicho: 37, 38, 39 &amp; 40</li></ol><h3>Expressões</h3><ul><li><b>coelho da Páscoa</b></li></ul><h2>Etimologia</h2><p>Do latim</p>`,
'* {{trad|es|conejo}}\n* {{trad|en|rabbit|bunny}}\n* {{trad|en|rabbit}}');

test('o verbete separa sentidos, exemplos e traduções', () => {
  const { parseDefinition } = load('dictionary.ts', memory());
  const value = parseDefinition(coelho);
  assert.deepEqual(value.languages, [{ name: 'Português', meanings: [{ kind: 'Substantivo', detail: 'co.e.lho, masculino', senses: [
    { text: '(zoologia) mamífero herbívoro', example: 'Pelo menos 30 coelhos foram encontrados.' },
    { text: 'no jogo do bicho: 37, 38, 39 & 40', example: undefined }] }] }]);
  assert.deepEqual(value.translations, [{ language: 'Inglês', words: ['rabbit', 'bunny'] }, { language: 'Espanhol', words: ['conejo'] }]);
  const verb = parseDefinition(page('caminhei', '<h1>Português</h1><h2>Forma verbal</h2><p><b>caminhei</b></p><ol><li>primeira pessoa do verbo <b>caminhar</b></li></ol>'));
  assert.equal(verb.base, 'caminhar');
  const english = parseDefinition(page('rabbit', '<h1>Inglês</h1><h2>Substantivo</h2><ol><li>coelho</li></ol>'));
  assert.deepEqual([english.languages[0].name, english.translations], ['Inglês', []]);
  assert.equal(parseDefinition({ query: { pages: [{ title: 'x', missing: true }] } }), undefined);
  assert.throws(() => parseDefinition({}));
});

test('a consulta envia só a palavra, guarda o resultado e avisa sem internet', async () => {
  const { defineWord, dictionaryTerm, translateLink } = load('dictionary.ts', memory());
  const calls = [];
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => { calls.push(new URL(url).searchParams.get('titles')); return { ok: true, status: 200, json: async () => coelho }; };
    const signal = new AbortController().signal;
    assert.equal((await defineWord('Coelho', signal)).word, 'coelho');
    globalThis.fetch = async () => { throw new TypeError('offline'); };
    assert.equal((await defineWord('coelho', signal)).word, 'coelho');
    await assert.rejects(defineWord('outra', signal), /Sem conexão/);
    assert.deepEqual(calls, ['coelho']);
  } finally { globalThis.fetch = original; }
  assert.equal(dictionaryTerm(' “coelho”, '), 'coelho');
  assert.equal(dictionaryTerm('uma frase bem mais longa que isso'), undefined);
  assert.equal(dictionaryTerm('a|b'), undefined);
  assert.equal(new URL(translateLink('Ele não veio')).searchParams.get('tl'), 'en');
  assert.equal(new URL(translateLink('He was not there')).searchParams.get('tl'), 'pt');
  assert.equal(new URL(translateLink('coelho', true)).searchParams.get('tl'), 'en');
});

test('as anotações acompanham a obra que troca de identidade, sem duplicar', async () => {
  const storage = memory();
  const { changeNotebook, moveNotebook, putCharacter, putMark, readNotebook } = load('notebook.ts', storage);
  const mark = (id, word) => ({ id, place: { section: 0, word, count: 2 }, quote: 'um trecho', color: 'gold' });
  await changeNotebook('conta', 'device:a', (notebook) => putCharacter(putMark(notebook, mark('m1', 9)), { id: 'p1', name: 'Ana', aliases: [] }));
  await changeNotebook('conta', 'cloud:a', (notebook) => putMark(notebook, mark('m2', 1)));
  await moveNotebook('conta', 'device:a', 'cloud:a');
  await moveNotebook('conta', 'device:a', 'cloud:a');
  await moveNotebook('conta', 'cloud:a', 'cloud:a');
  const moved = await readNotebook('conta', 'cloud:a');
  assert.deepEqual(moved.marks.map(({ id }) => id), ['m2', 'm1']);
  assert.deepEqual(moved.characters.map(({ name }) => name), ['Ana']);
  assert.equal((await readNotebook('conta', 'device:a')).marks.length, 0);
});

test('desfazer uma remoção devolve o item como era e na ordem do livro', () => {
  const { emptyNotebook, putMark, removeFrom, restoreTo } = load('notebook.ts', memory());
  const mark = (id, section) => ({ id, place: { section, word: 0, count: 1 }, quote: 'x', note: id });
  const full = putMark(putMark(emptyNotebook, mark('a', 0), 5), mark('b', 2), 6);
  assert.deepEqual(restoreTo(removeFrom(full, 'marks', 'a'), { marks: [full.marks[0]] }), full);
});

test('cada formato diz se o texto pode ser selecionado', () => {
  const { textSupport } = load('notebook.ts', memory());
  const selectable = (mobile) => ['epub', 'pdf', 'cbz', 'cbr'].map((format) => textSupport(format, mobile).selectable);
  assert.deepEqual(selectable(false), [true, true, false, false]);
  assert.deepEqual(selectable(true), [true, false, false, false]);
});

test('o código de anotações embutido no EPUB está em dia', () => {
  require('node:child_process').execFileSync(process.execPath, [path.join(__dirname, 'build-notes-reader.mjs'), '--check'], { stdio: 'pipe' });
});
