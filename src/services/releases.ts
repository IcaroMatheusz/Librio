const LATEST_RELEASE_API = "https://api.github.com/repos/IcaroMatheusz/Librio/releases/latest";

export const RELEASES_URL = "https://github.com/IcaroMatheusz/Librio/releases/latest";

/** O nome do APK não muda entre versões, então este endereço vale mesmo sem consultar o GitHub. */
export const LATEST_APK_URL = `${RELEASES_URL}/download/Librio-Android.apk`;

/** Novidades de cada versão, no próprio site. */
export const VERSIONS_PATH = "/versoes";

/** A mesma página para quem está no app instalado, que não tem as rotas do site. */
export const VERSIONS_URL = `https://librio-red.vercel.app${VERSIONS_PATH}`;

/** Endereços dos instaladores de uma versão. Os nomes são definidos em .github/workflows/desktop-release.yml. */
export function releaseFiles(version: string): Required<Release> {
  const base = `https://github.com/IcaroMatheusz/Librio/releases/download/v${version}`;
  return { version, desktop: `${base}/Librio-Setup-${version}.exe`, android: `${base}/Librio-Android.apk` };
}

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
