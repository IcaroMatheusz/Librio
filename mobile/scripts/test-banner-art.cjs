const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { Module } = require('node:module');
const { test } = require('node:test');
const { buildSync } = require('esbuild');

function loadSource(file) {
  const filename = path.join(__dirname, '../..', file);
  const { outputFiles } = buildSync({
    entryPoints: [filename], bundle: true, platform: 'node', packages: 'external', format: 'cjs', write: false,
  });
  const compiled = new Module(filename, module);
  compiled._compile(outputFiles[0].text, filename);
  return compiled.exports;
}

const { bannerBand, bannerPages, openingPages, spread } = loadSource('mobile/src/lib/bannerArt.ts');
const { cutBackground } = loadSource('src/shelf/logoCut.ts');
const { logoBox, logoFits } = loadSource('mobile/src/lib/logo.ts');
const pages = (count, width, height = Math.round(width * 1.5)) => Array.from({ length: count }, () => ({ width, height }));

function picture(width, height, color) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...color(x, y), 255], (y * width + x) * 4);
  return { width, height, data };
}

test('as sugestões ficam no começo da obra', () => {
  assert.equal(openingPages(5), 5);
  assert.equal(openingPages(20), 8);
  assert.equal(openingPages(200), 60);
  assert.ok(bannerPages(pages(200, 2000), false).flat().every((page) => page < 60));
  assert.ok(bannerPages(pages(200, 2000), false).length <= 14);
});

test('spread mantém o primeiro e não repete', () => {
  const picked = spread([...Array(50).keys()], 8);
  assert.equal(picked[0], 0);
  assert.equal(new Set(picked).size, 8);
});

test('páginas estreitas se juntam às vizinhas até a largura mínima', () => {
  assert.deepEqual(bannerPages(pages(9, 900), false), [[1, 2], [3, 4], [5, 6]]);
  assert.deepEqual(bannerPages(pages(8, 700), false), [[1, 2, 3], [4, 5, 6]]);
  assert.deepEqual(bannerPages(pages(8, 300), false), []);
  assert.deepEqual(bannerPages([], false), []);
});

test('PDF usa a página sozinha, e páginas duplas vêm primeiro', () => {
  assert.deepEqual(bannerPages(pages(3, 600), true), [[0], [1], [2]]);
  const sizes = pages(8, 2000);
  sizes[5] = { width: 4000, height: 3000 };
  assert.deepEqual(bannerPages(sizes, false)[0], [5]);
});

test('a faixa escolhida é a que tem desenho, e página de texto não serve', () => {
  const drawing = picture(340, 510, (x, y) => (y > 380 && y < 480 ? [(x * 7) % 256, (y * 11) % 256, 90] : [255, 255, 255]));
  const band = bannerBand(drawing);
  const top = band.y * (510 - 80);
  assert.ok(top >= 375 && top <= 405, `faixa em ${top}`);
  assert.equal(bannerBand(picture(340, 510, (x, y) => (y % 12 < 4 && x % 5 < 2 ? [20, 20, 20] : [250, 248, 240]))), undefined);
  assert.equal(bannerBand(picture(340, 510, () => [120, 90, 60])), undefined);
});

test('o recorte da logo apaga o fundo, preserva o miolo e apara as sobras', () => {
  const logo = () => picture(60, 40, (x, y) => (x >= 20 && x < 40 && y >= 10 && y < 30 ? (x === 30 && y === 20 ? [200, 30, 30] : [250, 240, 40]) : [200 + (x % 3), 30, 30]));
  const cut = logo();
  assert.deepEqual(cutBackground(cut, 20), { x: 20, y: 10, width: 20, height: 20 });
  assert.equal(cut.data[3], 0);
  assert.equal(cut.data[(20 * 60 + 30) * 4 + 3], 255);
  assert.deepEqual(cutBackground(logo(), 0), { x: 0, y: 0, width: 60, height: 40 });
  assert.equal(cutBackground(picture(10, 10, () => [9, 9, 9]), 20), undefined);
});

test('a logo cabe no lugar do título sem esticar', () => {
  assert.deepEqual(logoBox(4, 200, 96), { width: 200, height: 50 });
  assert.deepEqual(logoBox(1, 200, 96), { width: 96, height: 96 });
  assert.equal(logoFits({ width: 240, height: 40 }), true);
  assert.equal(logoFits({ width: 239, height: 400 }), false);
});

test('a página de recorte do celular está em dia com o código', () => {
  execFileSync(process.execPath, [path.join(__dirname, 'build-logo-cutter.mjs'), '--check']);
});
