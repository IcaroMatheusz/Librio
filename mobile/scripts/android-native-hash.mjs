// Identifies the native part of the Android app. While it stays the same,
// phones can receive a new version as an update instead of a new APK, and the
// build can reuse the compiled cache. The app version is left out on purpose.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function androidNativeHash() {
  const hash = createHash('sha256');

  const lock = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  delete lock.version;
  delete lock.packages[''].version;
  hash.update(JSON.stringify(lock));

  // Fields that prepare-android-release.mjs fills in for each release.
  const { expo } = JSON.parse(readFileSync(path.join(root, 'app.json'), 'utf8'));
  delete expo.version;
  delete expo.runtimeVersion;
  delete expo.android.versionCode;
  delete expo.updates?.url;
  delete expo.extra?.eas;
  if (expo.extra && !Object.keys(expo.extra).length) delete expo.extra;
  hash.update(JSON.stringify(expo));

  const files = ['modules', 'plugins'].flatMap((folder) =>
    readdirSync(path.join(root, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name))));
  files.push('scripts/build-android.sh', 'scripts/pdf-tiles.mjs',
    expo.icon, expo.android.adaptiveIcon.foregroundImage, expo.android.adaptiveIcon.monochromeImage);

  for (const file of files.map((name) => path.normalize(name).replaceAll('\\', '/')).sort()) {
    const content = readFileSync(path.join(root, file));
    hash.update(`\0${file}\0`)
      .update(file.endsWith('.png') ? content : content.toString('utf8').replaceAll('\r\n', '\n'));
  }
  return hash.digest('hex').slice(0, 32);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(androidNativeHash());
