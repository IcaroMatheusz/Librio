const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream, existsSync, statSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const exported = path.resolve(process.argv[2] ?? 'mobile/dist');
const mime = { '.js': 'application/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg' };
const server = createServer((request, response) => {
  const candidate = path.resolve(exported, '.' + decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname));
  const inside = candidate.startsWith(exported + path.sep);
  const target = request.url === '/editorial-fixture.jpg' ? path.join(__dirname, '../assets/bleach_wallpaper.jpg')
    : inside && existsSync(candidate) && statSync(candidate).isFile() ? candidate : path.join(exported, 'index.html');
  response.setHeader('Content-Type', mime[path.extname(target)] ?? 'application/octet-stream');
  createReadStream(target).pipe(response);
});

async function run() {
  assert.ok(existsSync(path.join(exported, 'index.html')), 'Execute expo export --platform web antes do teste.');
  const executablePath = process.env.LIBRIO_SMOKE_BROWSER;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = 'http://127.0.0.1:' + server.address().port;
    const now = new Date();
    const localDay = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
    const sourceUri = (key) => 'content://provider/document/primary%3AHQ%2FAbsolute%20Flash%20%23' + key + '.cbz';
    const fixture = {
      'librio:local-library:v2': ['01', '03', '30'].map((key) => ({
        catalogId: key, uri: 'file:///fixture/' + key + '.cbz', sourceUri: sourceUri(key),
        name: 'Absolute Flash #' + key + '.cbz', format: 'cbz', size: 24, category: 'DC Comics',
      })),
      ['librio:reader-progress:' + sourceUri('01')]: { percent: 42, page: 7, lastReadAt: now.getTime() },
      'librio:organization:v1:device': {
        version: 1, edits: { 'device:01': { cover: address + '/editorial-fixture.jpg' } }, groups: [
          { id: 'flash', kind: 'series', title: 'Absolute Flash', members: ['01', '03', '30'].map((key) => ({ work: 'device:' + key, issue: key })) },
          { id: 'universo', kind: 'volume', title: 'Universo Absolute', members: [{ work: 'device:03' }, { work: 'device:01' }] },
        ],
      },
      ['librio:activity:v1:device:' + localDay + ':fixture']: {
        id: 'device:03', title: 'Absolute Flash #03', format: 'cbz', session: 'fixture', date: localDay,
        start: now.getTime() - 60_000, end: now.getTime(), duration: 60_000, pages: { 1: 1, 2: 2 }, completed: true, progress: 100,
      },
    };
    const configurations = [
      { width: 393, height: 852, theme: 'dark' }, { width: 393, height: 852, theme: 'light' },
      { width: 1150, height: 740, theme: 'dark' }, { width: 1150, height: 740, theme: 'light' },
    ];
    for (const { theme, ...viewport } of configurations) {
      const context = await browser.newContext({ viewport });
      let catalogRequests = 0;
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin === address) return route.continue();
        if (url.hostname === 'openlibrary.org' && url.pathname === '/search.json') {
          catalogRequests += 1;
          assert.equal(url.searchParams.get('title'), 'Edição pública');
          return route.fulfill({ json: { docs: [{
            key: '/works/OL123W', title: 'Edição pública', publisher: ['Editora externa'], author_name: ['Autoria de catálogo'], first_publish_year: 2024,
          }] }, headers: { 'Access-Control-Allow-Origin': '*' } });
        }
        if (url.hostname === 'openlibrary.org' && url.pathname === '/works/OL123W.json') {
          return route.fulfill({ json: { description: 'Descrição bibliográfica da edição pública.' }, headers: { 'Access-Control-Allow-Origin': '*' } });
        }
        return route.abort();
      });
      const page = await context.newPage();
      await page.addInitScript(({ fixture, theme }) => {
        if (localStorage.getItem('editorial-smoke-seeded')) return;
        for (const [key, value] of Object.entries(fixture)) localStorage.setItem(key, JSON.stringify(value));
        localStorage.setItem('librio:library-theme', theme);
        localStorage.setItem('editorial-smoke-seeded', 'true');
      }, { fixture, theme });
      await page.goto(address + '/library?offline=1');
      await page.getByRole('tab', { name: 'Agrupado' }).waitFor();
      await page.getByRole('button', { name: 'Abrir Absolute Flash', exact: true }).click();
      await page.getByText('3 edições no acervo', { exact: true }).filter({ visible: true }).waitFor();
      if (process.env.LIBRIO_SMOKE_SCREENSHOTS) {
        await page.screenshot({ path: path.join(process.env.LIBRIO_SMOKE_SCREENSHOTS, 'series-' + viewport.width + '-' + theme + '.png') });
      }
      await page.getByRole('button', { name: 'Exibir lista' }).click();
      await page.getByText('Absolute Flash #30', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      const search = page.getByRole('textbox', { name: 'Buscar no acervo' });
      await search.fill('Absolute Flash #03');
      await page.getByRole('button', { name: 'Abrir Absolute Flash #03', exact: true }).click();
      await page.getByRole('button', { name: 'Opções da obra' }).click();
      await page.getByRole('button', { name: 'Editar metadados', exact: true }).click();
      await page.getByRole('textbox', { name: 'Editora', exact: true }).fill('Editora Revisada');
      await page.getByRole('tab', { name: 'Buscar metadados', exact: true }).click();
      const title = page.getByRole('textbox', { name: 'Título para pesquisa' });
      assert.equal(await title.inputValue(), '');
      assert.equal(catalogRequests, 0);
      await title.fill('Edição pública');
      await page.getByRole('button', { name: 'Buscar metadados', exact: true }).click();
      await page.getByRole('button', { name: 'Edição pública', exact: true }).click();
      await page.getByRole('checkbox', { name: 'Descrição' }).click();
      assert.equal(await page.getByRole('checkbox', { name: 'Editora', exact: true }).getAttribute('aria-checked'), 'false');
      await page.getByRole('button', { name: 'Aplicar campos selecionados' }).click();
      await page.getByRole('button', { name: 'Salvar', exact: true }).click();
      await page.getByText(/^Editora Revisada(?: ·|$)/).waitFor();
      await page.getByText('Descrição bibliográfica da edição pública.', { exact: true }).waitFor();
      assert.equal(catalogRequests, 1);
      await page.getByRole('button', { name: 'Ler', exact: true }).click();
      await page.waitForURL((url) => url.pathname === '/reader/local' && url.searchParams.get('localKey') === 'device:03');
      await page.getByText('Absolute Flash #03.cbz', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Selecionar arquivo original' }).waitFor();
      await page.getByRole('button', { name: 'Voltar à estante' }).click();
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await search.fill('');
      await page.getByRole('button', { name: 'Continuar Absolute Flash #01', exact: true }).click();
      await page.waitForURL((url) => url.pathname === '/reader/local' && url.searchParams.get('localKey') === 'device:01');
      await page.getByText('Absolute Flash #01.cbz', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Voltar à estante' }).click();
      await page.getByRole('button', { name: /Universo Absolute/ }).click();
      await page.getByText('2 capítulos', { exact: true }).filter({ visible: true }).waitFor();
      assert.deepEqual(await page.getByText(/^Absolute Flash #0[13]$/).filter({ visible: true }).allTextContents(), ['Absolute Flash #03', 'Absolute Flash #01']);
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await page.getByRole('button', { name: 'Estatísticas de leitura' }).click();
      await page.getByText('Páginas únicas', { exact: true }).waitFor();
      await page.getByText('Calendário de atividade', { exact: true }).waitFor();
      if (process.env.LIBRIO_SMOKE_SCREENSHOTS) {
        await page.screenshot({ path: path.join(process.env.LIBRIO_SMOKE_SCREENSHOTS, 'statistics-' + viewport.width + '-' + theme + '.png') });
      }
      await page.getByRole('button', { name: '30 dias', exact: true }).click();
      await page.getByRole('button', { name: 'Hoje', exact: true }).click();
      await page.getByText('1 min', { exact: true }).first().waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      await context.close();
      console.log('Estante, série, catálogo, edição, volume e estatísticas em ' + viewport.width + ' × ' + viewport.height + ', tema ' + theme);
    }
  } finally { await browser.close(); server.close(); }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
