import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';

const LATEST_RELEASE_API = 'https://api.github.com/repos/IcaroMatheusz/Librio/releases/latest';
const APK_ASSET_NAME = 'librio-android.apk';
const DISMISSED_VERSION_KEY = 'librio.dismissed-android-update';

/** `apk` needs a new installation; `ready` is already downloaded and only needs a restart. */
export type AppUpdate =
  | { kind: 'apk'; version: string; downloadUrl: string }
  | { kind: 'ready'; version: string };

function versionParts(value: string) {
  return value.replace(/^v/i, '').split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
}

export function isVersionNewer(candidate: string, current: string) {
  const next = versionParts(candidate);
  const installed = versionParts(current);
  for (let index = 0; index < Math.max(next.length, installed.length); index += 1) {
    const delta = (next[index] ?? 0) - (installed[index] ?? 0);
    if (delta !== 0) return delta > 0;
  }
  return false;
}

/** Downloads a version that runs on the installed APK, when there is one. */
async function downloadUpdate(currentVersion: string): Promise<AppUpdate | null> {
  if (!Updates.isEnabled) return null;
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable) return null;
  const extra = 'extra' in check.manifest ? check.manifest.extra : undefined;
  const version = extra?.expoClient?.version;
  // A fresh APK also sees the update published for its own version.
  if (!version || !isVersionNewer(version, currentVersion)) return null;
  await Updates.fetchUpdateAsync();
  return { kind: 'ready', version };
}

export async function checkForAppUpdate(currentVersion: string): Promise<AppUpdate | null> {
  // The APK stays as the way out when the update service fails.
  const ready = await downloadUpdate(currentVersion).catch(() => null);
  if (ready) return ready;

  const response = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error(`GitHub respondeu com HTTP ${response.status}.`);

  const release: unknown = await response.json();
  if (typeof release !== 'object' || release === null) return null;
  const data = release as { tag_name?: unknown; assets?: unknown };
  if (typeof data.tag_name !== 'string' || !Array.isArray(data.assets)) return null;
  const asset = data.assets.find((entry) => {
    if (typeof entry !== 'object' || entry === null) return false;
    const candidate = entry as { name?: unknown; browser_download_url?: unknown };
    return typeof candidate.name === 'string'
      && candidate.name.toLowerCase() === APK_ASSET_NAME
      && typeof candidate.browser_download_url === 'string';
  }) as { browser_download_url: string } | undefined;

  if (!asset || !isVersionNewer(data.tag_name, currentVersion)) return null;
  const dismissed = await AsyncStorage.getItem(DISMISSED_VERSION_KEY);
  if (dismissed === data.tag_name) return null;
  return { kind: 'apk', version: data.tag_name.replace(/^v/i, ''), downloadUrl: asset.browser_download_url };
}

export async function dismissAppUpdate(update: AppUpdate) {
  // A downloaded update opens by itself next time, so there is nothing to remember.
  if (update.kind === 'ready') return;
  await AsyncStorage.setItem(DISMISSED_VERSION_KEY, `v${update.version.replace(/^v/i, '')}`);
}

export async function restartIntoUpdate() {
  await Updates.reloadAsync();
}
