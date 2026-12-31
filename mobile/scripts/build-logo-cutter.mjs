import { access, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Monta a página que recorta a logo da capa. Com --check, só confere se o arquivo está em dia.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.platform === 'win32' && !process.env.ESBUILD_BINARY_PATH) {
  const localBinary = path.join(root, 'node_modules/@esbuild/win32-x64/esbuild.exe');
  try { await access(localBinary); process.env.ESBUILD_BINARY_PATH = localBinary; } catch { /* O esbuild resolve o binário nas demais plataformas. */ }
}
const { build } = await import('esbuild');
const outPath = path.join(root, 'src/lib/logoCutterPage.ts');
const result = await build({
  entryPoints: [path.join(root, 'reader-build/logo-entry.ts')],
  bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true, charset: 'ascii', write: false, logLevel: 'warning',
});
const code = result.outputFiles[0].text.trim().replaceAll('</script', '<\\/script');
// The page only reads the cover from the device and never reaches the network.
const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src file:";
const range = (id, label) => `<label>${label}<input type="range" id="${id}" min="0" max="100"></label>`;
const page = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><meta http-equiv="Content-Security-Policy" content="${policy}"><style>
*{box-sizing:border-box}
body{margin:0;background:var(--raised);color:var(--text);font:14px/20px sans-serif;-webkit-user-select:none;user-select:none}
[hidden]{display:none!important}
p{margin:0 0 8px;color:var(--secondary)}
#stage{position:relative;width:fit-content;margin:0 auto 12px;overflow:hidden;border-radius:10px;touch-action:none}
#cover{display:block;max-width:100%;max-height:44vh}
#mark{position:absolute;border:2px solid #FEE685;box-shadow:0 0 0 999px rgba(0,0,0,.5)}
#board{display:flex;align-items:center;justify-content:center;height:112px;margin-bottom:12px;padding:12px;border-radius:12px;background:linear-gradient(115deg,#211D30,#32274F 65%,#2B1F24)}
#preview{max-width:100%;max-height:100%}
label{display:block;font-weight:600;color:var(--secondary)}
input{display:block;width:100%;height:36px;margin:0;accent-color:var(--accent)}
#edges{display:grid;grid-template-columns:1fr 1fr;gap:0 16px}
#empty{color:var(--danger)}
</style></head><body><div id="tool" hidden><p>Arraste o dedo sobre a capa para marcar a logo, com uma folga em volta das letras.</p>
<div id="stage"><canvas id="cover" role="img" aria-label="Capa da obra"></canvas><div id="mark"></div></div>
<div id="board"><canvas id="preview" role="img" aria-label="Pr\u00e9via da logo"></canvas></div>
<p id="empty" role="alert" hidden>N\u00e3o sobrou nada no recorte. Diminua \u201cTirar o fundo\u201d.</p>
<label><span id="amount-text"></span><input type="range" id="amount" min="0" max="100" value="25"></label>
<div id="edges">${range('x', 'Esquerda')}${range('y', 'Topo')}${range('width', 'Largura')}${range('height', 'Altura')}</div></div>
<script>${code}</script></body></html>`;
const output = `// Gerado por scripts/build-logo-cutter.mjs a partir de reader-build/logo-entry.ts. Não edite aqui.\nexport const logoCutterPage = ${JSON.stringify(page)};\n`;
if (process.argv.includes('--check')) {
  if (await readFile(outPath, 'utf8').then((text) => text.replaceAll('\r\n', '\n'), () => '') !== output) {
    console.error('src/lib/logoCutterPage.ts está desatualizado: rode npm run build:logo-cutter.');
    process.exit(1);
  }
} else {
  await writeFile(outPath, output);
  console.log(`Recorte da logo gerado: ${path.relative(root, outPath)}`);
}
