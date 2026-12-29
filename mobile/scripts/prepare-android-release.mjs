// Fills app.json on the CI runner. The APK and the update published for the
// same tag must run this script, so that both carry the same runtime version.
import { readFileSync, writeFileSync } from 'node:fs';
import { androidNativeHash } from './android-native-hash.mjs';

const { LIBRIO_VERSION, LIBRIO_VERSION_CODE, EXPO_PROJECT_ID } = process.env;
if (!/^v?\d+\.\d+\.\d+(-[\w.]+)?$/.test(LIBRIO_VERSION ?? '')) throw new Error(`Versão inválida: ${LIBRIO_VERSION}`);
if (!(Number(LIBRIO_VERSION_CODE) > 0)) throw new Error(`Código de versão inválido: ${LIBRIO_VERSION_CODE}`);
if (!/^[0-9a-f-]{36}$/i.test(EXPO_PROJECT_ID ?? '')) {
  throw new Error('Configure a variável EXPO_PROJECT_ID nas configurações do repositório.');
}

const file = new URL('../app.json', import.meta.url);
const runtimeVersion = androidNativeHash();
const config = JSON.parse(readFileSync(file, 'utf8'));
config.expo.version = LIBRIO_VERSION.replace(/^v/, '');
config.expo.android.versionCode = Number(LIBRIO_VERSION_CODE);
config.expo.runtimeVersion = runtimeVersion;
config.expo.updates.url = `https://u.expo.dev/${EXPO_PROJECT_ID}`;
config.expo.extra = { ...config.expo.extra, eas: { projectId: EXPO_PROJECT_ID } };
writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
console.log(`Librio ${config.expo.version}, base nativa ${runtimeVersion}`);
