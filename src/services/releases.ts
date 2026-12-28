const LATEST_RELEASE_API = "https://api.github.com/repos/IcaroMatheusz/Librio/releases/latest";

export const RELEASES_URL = "https://github.com/IcaroMatheusz/Librio/releases/latest";

/** O nome do APK não muda entre versões, então este endereço vale mesmo sem consultar o GitHub. */
export const LATEST_APK_URL = `${RELEASES_URL}/download/Librio-Android.apk`;

export interface Release {
  version: string;
  desktop?: string;
  android?: string;
}

export async function latestRelease(signal: AbortSignal): Promise<Release> {
  const response = await fetch(LATEST_RELEASE_API, {
    headers: { Accept: "application/vnd.github+json" },
    signal,
  });
  if (!response.ok) throw new Error(`GitHub respondeu com HTTP ${response.status}.`);
  const data = (await response.json()) as {
    tag_name?: string;
    assets?: { name: string; browser_download_url: string }[];
  };
  const find = (test: RegExp) => data.assets?.find(({ name }) => test.test(name))?.browser_download_url;
  return {
    version: (data.tag_name ?? "").replace(/^v/, ""),
    desktop: find(/setup.*\.exe$/i),
    android: find(/^librio-android\.apk$/i),
  };
}
