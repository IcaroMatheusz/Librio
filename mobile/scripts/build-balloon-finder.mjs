import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.platform === 'win32' && !process.env.ESBUILD_BINARY_PATH) {
  const localBinary = path.join(root, 'node_modules/@esbuild/win32-x64/esbuild.exe');
  try { await access(localBinary); process.env.ESBUILD_BINARY_PATH = localBinary; } catch { /* O esbuild resolve o binário nas demais plataformas. */ }
}
const { build } = await import('esbuild');
const outPath = path.join(root, 'assets/balloon-finder.txt');
const result = await build({
  entryPoints: [path.join(root, 'reader-build/balloon-entry.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  write: false,
  define: { 'import.meta.url': 'location.href' },
  logLevel: 'warning',
});
const code = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
// The page only reads files of the app itself and never reaches the network.
const policy = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; connect-src file:";
await writeFile(outPath, `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"></head><body><script>${code}</script></body></html>\n`);
console.log(`Localizador de balões gerado: ${path.relative(root, outPath)}`);
