import { access, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Empacota as anotações para a página do EPUB. Com --check, só confere se o arquivo está em dia.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.platform === 'win32' && !process.env.ESBUILD_BINARY_PATH) {
  const localBinary = path.join(root, 'node_modules/@esbuild/win32-x64/esbuild.exe');
  try { await access(localBinary); process.env.ESBUILD_BINARY_PATH = localBinary; } catch { /* O esbuild resolve o binário nas demais plataformas. */ }
}
const { build } = await import('esbuild');
const outPath = path.join(root, 'src/lib/notesReader.ts');
const result = await build({
  entryPoints: [path.join(root, 'reader-build/notes-entry.ts')],
  bundle: true, format: 'iife', platform: 'browser', target: 'es2020', minify: true, charset: 'ascii', write: false, logLevel: 'warning',
});
const code = result.outputFiles[0].text.trim().replaceAll('</script', '<\\/script');
const output = `// Gerado por scripts/build-notes-reader.mjs a partir de reader-build/notes-entry.ts. Não edite aqui.\nexport const notesReader = ${JSON.stringify(code)};\n`;
if (process.argv.includes('--check')) {
  if (await readFile(outPath, 'utf8').then((text) => text.replaceAll('\r\n', '\n'), () => '') !== output) {
    console.error('src/lib/notesReader.ts está desatualizado: rode npm run build:notes-reader.');
    process.exit(1);
  }
} else {
  await writeFile(outPath, output);
  console.log(`Anotações do EPUB geradas: ${path.relative(root, outPath)}`);
}
