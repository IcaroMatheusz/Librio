import { useEffect, useState } from "react";
import { Download, Smartphone } from "lucide-react";

import bleach from "../../assets/bleach.png";
import harryPotter from "../../assets/harrypotter.png";
import spawn from "../../assets/spawn.webp";
import { buttonClass } from "../../ui/styles";

const LATEST_RELEASE_API = "https://api.github.com/repos/IcaroMatheusz/Librio/releases/latest";
const RELEASES_URL = "https://github.com/IcaroMatheusz/Librio/releases/latest";

const CHARACTERS = [
  { image: spawn, name: "Spawn lendo" },
  { image: bleach, name: "Ichigo e Rukia" },
  { image: harryPotter, name: "Harry Potter" },
] as const;

interface Release {
  version: string;
  desktop?: string;
  android?: string;
}

async function latestRelease(signal: AbortSignal): Promise<Release> {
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

export default function DownloadPage() {
  const [release, setRelease] = useState<Release>();
  const [failed, setFailed] = useState(false);
  const [{ image, name }] = useState(() => CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)]);
  const installed = Boolean(window.librioDesktop);

  useEffect(() => {
    const controller = new AbortController();
    latestRelease(controller.signal).then(setRelease, () => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, []);

  const status = release?.version ? `Versão ${release.version}` : failed ? "Não foi possível consultar a versão agora" : "Consultando a versão…";
  const apps = [
    {
      title: "Celular Android",
      detail: "Leia sem internet, com a mesma estante, os mesmos volumes e a página em que parou.",
      action: "Baixar APK",
      icon: Smartphone,
      url: release?.android ?? RELEASES_URL,
    },
    ...(installed
      ? []
      : [
          {
            title: "Computador com Windows",
            detail: "Abra quadrinhos das suas pastas em tela cheia, com páginas duplas e atalhos de teclado. Atualiza sozinho.",
            action: "Baixar instalador",
            icon: Download,
            url: release?.desktop ?? RELEASES_URL,
          },
        ]),
  ];

  return (
    <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-16 sm:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div>
        <h1 className="max-w-[18ch] text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
          {installed ? "Continue no celular de onde parou" : "Leve o Librio com você"}
        </h1>
        <p className="mt-3 max-w-[56ch] text-[15px] leading-relaxed text-soft">
          Entre com a mesma conta e ligue “Sincronizar a leitura” nos dois aparelhos. As obras enviadas para a nuvem aparecem em ambos.
        </p>
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {apps.map(({ title, detail, action, icon: Icon, url }) => (
            <li key={title} className="flex flex-wrap items-center gap-x-8 gap-y-4 py-5">
              <div className="min-w-0 flex-1 basis-64">
                <h2 className="text-lg font-bold">{title}</h2>
                <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-mute">{detail}</p>
              </div>
              <a href={url} target="_blank" rel="noreferrer" className={buttonClass("primary")}>
                <Icon aria-hidden="true" size={16} />
                {action}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-mute">{status}</p>
      </div>
      <img src={image} alt={name} className="character-enter mx-auto max-h-[62vh] w-full object-contain max-lg:hidden" />
    </div>
  );
}
