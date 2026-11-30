const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createReadStream, existsSync, statSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const exported = path.resolve(process.argv[2] ?? 'mobile/dist');
const envFile = path.join(__dirname, '../.env');
if (!process.env.EXPO_PUBLIC_SUPABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
const host = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL).origin;
const sessionKey = 'sb-' + new URL(host).hostname.split('.')[0] + '-auth-token';
const formats = { '.js': 'application/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' };
const server = createServer((request, response) => {
  const target = path.resolve(exported, '.' + new URL(request.url, 'http://127.0.0.1').pathname);
  const file = target.startsWith(exported + path.sep) && existsSync(target) && statSync(target).isFile()
    ? target : path.join(exported, 'index.html');
  response.setHeader('Content-Type', formats[path.extname(file)] ?? 'application/octet-stream');
  createReadStream(file).pipe(response);
});

async function run() {
  const browser = await chromium.launch(process.env.LIBRIO_SMOKE_BROWSER ? { executablePath: process.env.LIBRIO_SMOKE_BROWSER } : {});
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = 'http://127.0.0.1:' + server.address().port;
    const now = Math.floor(Date.now() / 1000);
    const id = '20000000-0000-4000-8000-000000000002';
    const user = { id, email: 'fixture@example.test', aud: 'authenticated', app_metadata: {}, user_metadata: {} };
    const jwt = (expires) => [Buffer.from('{}').toString('base64url'), Buffer.from(JSON.stringify({ sub: id, exp: expires, role: 'authenticated' })).toString('base64url'), 'fixture'].join('.');
    for (const mode of ['valid', 'offline', 'expired', 'anonymous']) {
      const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin === address) return route.continue();
        if (url.origin !== host) return route.abort();
        if (mode === 'offline') return route.abort('internetdisconnected');
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (url.pathname.endsWith('/auth/v1/token')) {
          return route.fulfill({ status: 400, headers, json: { code: 'refresh_token_not_found', msg: 'Expired fixture' } });
        }
        if (url.pathname.endsWith('/auth/v1/user')) return route.fulfill({ headers, json: user });
        return route.fulfill({ headers, json: [] });
      });
      const page = await context.newPage();
      const expiry = mode === 'valid' ? now + 3600 : now - 10;
      const fixture = mode === 'anonymous' ? undefined : {
        user, expires_at: expiry, expires_in: 3600, token_type: 'bearer', access_token: jwt(expiry), refresh_token: 'refresh-fixture',
      };
      await page.addInitScript(({ id, sessionKey, fixture }) => {
        if (fixture) {
          localStorage.setItem(sessionKey, JSON.stringify(fixture));
          localStorage.setItem('librio:cloud-account:v1', id);
          localStorage.setItem('librio:cloud-catalog:v1:' + id, JSON.stringify({
            books: [{ id: 'example', user_id: id, title: 'Acervo da conta', file_type: 'cbz', file_size: 10 }],
            progress: {},
          }));
        }
        window.loginWasShown = false;
        new MutationObserver(() => {
          if (document.body?.textContent.includes('Entrar no Librio')) window.loginWasShown = true;
        }).observe(document, { subtree: true, childList: true, characterData: true });
      }, { id, sessionKey, fixture });
      await page.goto(address + (mode === 'anonymous' ? '/profile' : '/'));
      if (mode === 'valid' || mode === 'offline') {
        await page.getByText('Minha estante', { exact: false }).waitFor();
        assert.equal(await page.evaluate(() => window.loginWasShown), false);
        if (mode === 'offline') await page.getByRole('button', { name: 'Abrir Acervo da conta' }).waitFor();
      } else {
        await page.getByRole('heading', { name: 'Entrar no Librio' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Abrir Acervo da conta' }).count(), 0);
        await page.getByRole('button', { name: 'Ler arquivos sem conta' }).click();
        await page.getByText('Minha estante', { exact: false }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Abrir Acervo da conta' }).count(), 0);
      }
      console.log('Inicialização e isolamento verificados no cenário ' + mode);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
