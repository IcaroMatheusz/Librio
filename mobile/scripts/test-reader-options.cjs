const assert = require('node:assert/strict');
const path = require('node:path');
const { Module } = require('node:module');
const { test } = require('node:test');
const { buildSync } = require('esbuild');

function loadSource(file) {
  const filename = path.join(__dirname, '../src/lib', file);
  const { outputFiles } = buildSync({
    entryPoints: [filename], bundle: true, platform: 'node', packages: 'external', format: 'cjs', write: false,
  });
  const compiled = new Module(filename, module);
  compiled._compile(outputFiles[0].text, filename);
  return compiled.exports;
}

test('zonas laterais mantêm o comportamento antigo e invertem no mangá', () => {
  const { tapAction } = loadSource('tapZones.ts');
  assert.equal(tapAction(0.1, 0.5, 'sides', false, false), -1);
  assert.equal(tapAction(0.5, 0.5, 'sides', false, false), 'menu');
  assert.equal(tapAction(0.9, 0.5, 'sides', false, false), 1);
  assert.equal(tapAction(0.1, 0.5, 'sides', false, true), 1);
  assert.equal(tapAction(0.9, 0.5, 'sides', false, true), -1);
  assert.equal(tapAction(0.1, 0.5, 'sides', true, false), 1);
});

test('cada desenho cobre a tela inteira sem buracos nem sobreposição', () => {
  const { tapZones, tapLayouts } = loadSource('tapZones.ts');
  for (const layout of tapLayouts) {
    for (const rtl of [false, true]) {
      const zones = tapZones(layout, false, rtl);
      const area = zones.reduce((sum, zone) => sum + zone.width * zone.height, 0);
      assert.ok(Math.abs(area - 1) < 1e-9, `${layout} cobre ${area}`);
      for (let x = 0.01; x < 1; x += 0.07) {
        for (let y = 0.01; y < 1; y += 0.07) {
          const hits = zones.filter((zone) => x >= zone.x && x < zone.x + zone.width && y >= zone.y && y < zone.y + zone.height);
          assert.equal(hits.length, 1, `${layout} em ${x},${y}`);
        }
      }
    }
  }
});

test('o desenho Kindle abre o menu pelo topo e avança quase toda a tela', () => {
  const { tapAction } = loadSource('tapZones.ts');
  assert.equal(tapAction(0.5, 0.05, 'kindle', false, false), 'menu');
  assert.equal(tapAction(0.1, 0.5, 'kindle', false, false), -1);
  assert.equal(tapAction(0.4, 0.5, 'kindle', false, false), 1);
  assert.equal(tapAction(0.5, 0.9, 'edges', false, false), -1);
  assert.equal(tapAction(0.05, 0.5, 'edges', false, false), 1);
});

test('o progresso pula os modos que a obra não tem', () => {
  const { availableViews, nextView, shownView, progressLabel } = loadSource('progressViews.ts');
  const comic = { position: 10, total: 30, percent: 33, time: 'faltam 9 min', unit: 'página' };
  assert.deepEqual(availableViews(comic), ['time', 'percent', 'left']);
  assert.equal(nextView('time', comic), 'percent');
  assert.equal(nextView('left', comic), 'time');
  assert.equal(shownView('chapter', comic), 'time');
  assert.equal(progressLabel('left', comic), 'faltam 20 páginas');
  assert.equal(progressLabel('left', { ...comic, position: 29 }), 'falta 1 página');
  assert.equal(progressLabel('left', { ...comic, position: 30 }), 'Última página');
  assert.equal(progressLabel('percent', comic), '33% lido');
});

test('o tempo do capítulo é a parte do tempo total que ainda está nele', () => {
  const { chapterShare } = loadSource('progressViews.ts');
  assert.equal(chapterShare(3600, 250, 1000), 'faltam 15 min');
  assert.equal(chapterShare(60, 1, 1000), 'falta 1 min');
  assert.equal(chapterShare(7200, 1000, 1000), 'faltam 2 h');
  assert.equal(chapterShare(3600, 0, 1000), undefined);
});

test('preferências antigas do leitor ganham os padrões novos', () => {
  const { normalizeLook } = loadSource('readerLook.ts');
  const look = normalizeLook({ backdrop: 'black', balloons: true });
  assert.equal(look.backdrop, 'black');
  assert.equal(look.balloonShade, true);
  assert.equal(look.tapLayout, 'sides');
  assert.equal(look.autoHide, true);
  assert.equal(look.dim, 0);
  assert.equal(normalizeLook({ dim: 2, scrollSpeed: 1, tapLayout: 'nada' }).dim, 0);
  assert.equal(normalizeLook({ scrollSpeed: 1 }).scrollSpeed, 60);
  assert.equal(normalizeLook({ balloonShade: false, tapLayout: 'l' }).tapLayout, 'l');
});

test('temas de leitura têm cores para todos os temas listados e caem no do app', () => {
  const { readingThemeList, readingThemes, readingWidths } = loadSource('readingThemes.ts');
  for (const theme of readingThemeList) {
    if (theme === 'app') continue;
    for (const key of ['background', 'text', 'heading', 'muted']) assert.match(readingThemes[theme][key], /^#[0-9A-F]{6}$/i);
  }
  assert.ok(readingWidths.small > readingWidths.normal && readingWidths.normal > readingWidths.large);
  const { normalizeLook } = loadSource('readerLook.ts');
  assert.equal(normalizeLook({}).readingTheme, 'app');
  assert.equal(normalizeLook({ readingTheme: 'breu', readingAlign: 'justify' }).readingTheme, 'breu');
  assert.equal(normalizeLook({ readingMargin: 'enorme' }).readingMargin, 'normal');
});
