import { useEffect } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { isVersionNewer } from "@shared/appVersion";

import { DownloadLink } from "../../components/site/AppPanels";
import { SiteFoot, SiteTop } from "../../components/site/SiteFrame";
import { Wizard } from "../../components/Wizard";
import { useRelease } from "../../hooks/useRelease";
import { releaseFiles } from "../../services/releases";
import { PLACES, VERSIONS, type Version } from "./versions";

const dayFormat = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function VersionEntry({ entry: { version, date, title, changes }, latest }: { entry: Version; latest: boolean }) {
  const files = releaseFiles(version);
  const id = `v${version}`;
  return (
    <article id={id} aria-labelledby={`${id}-titulo`} className="site-version">
      <div className="site-version-side">
        <p className="site-version-number">
          <a href={`#${id}`} aria-label={`Link para a versão ${version}`}>
            {version}
          </a>
        </p>
        <time dateTime={date}>{dayFormat.format(new Date(date))}</time>
        {!latest && (
          <p className="site-version-files">
            <a href={files.desktop} aria-label={`Baixar a versão ${version} para Windows`}>
              Windows
            </a>
            <a href={files.android} aria-label={`Baixar a versão ${version} para Android`}>
              Android
            </a>
          </p>
        )}
      </div>
      <div className="site-version-notes">
        <h2 id={`${id}-titulo`}>{title}</h2>
        {(Object.keys(PLACES) as (keyof typeof PLACES)[]).map(
          (place) =>
            changes[place] && (
              <section key={place}>
                <h3>{PLACES[place]}</h3>
                <ul>
                  {changes[place].map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              </section>
            ),
        )}
        {latest && (
          <div className="site-actions">
            <DownloadLink release={files} app="desktop" />
            <DownloadLink release={files} app="android" />
          </div>
        )}
      </div>
    </article>
  );
}

export default function VersionsPage() {
  const release = useRelease();
  const { hash } = useLocation();
  const navigation = useNavigationType();

  // A página carrega depois da rota, então o navegador não acha sozinho a versão do endereço.
  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView({ behavior: "instant" });
    else if (navigation !== "POP") window.scrollTo({ top: 0, behavior: "instant" });
  }, [hash, navigation]);

  // O site pode ir ao ar antes dos instaladores: uma versão só aparece depois de publicada.
  const published = release?.version;
  const versions = published ? VERSIONS.filter(({ version }) => !isVersionNewer(version, published)) : VERSIONS;
  const unwritten = published && isVersionNewer(published, VERSIONS[0].version);

  return (
    <div className="site" data-librio="dark">
      <title>Novidades do Librio</title>
      <meta name="description" content="O que mudou em cada versão do Librio para Windows e Android." />
      <SiteTop />
      <main id="conteudo" tabIndex={-1}>
        <header className="site-versions-head">
          <div>
            <h1>O que mudou no Librio</h1>
            <p>As novidades de cada versão, da mais recente para a mais antiga.</p>
          </div>
          <Wizard mood="happy" className="site-wizard" />
        </header>
        {unwritten && (
          <section className="site-version-new" aria-label={`Versão ${published}`}>
            <p>A versão {published} já saiu. As novidades dela aparecem aqui em breve.</p>
            <div className="site-actions">
              <DownloadLink release={releaseFiles(published)} app="desktop" />
              <DownloadLink release={releaseFiles(published)} app="android" />
            </div>
          </section>
        )}
        {versions.map((entry, index) => (
          <VersionEntry key={entry.version} entry={entry} latest={index === 0 && !unwritten} />
        ))}
      </main>
      <SiteFoot>
        <Link to="/">Conhecer o Librio</Link>
      </SiteFoot>
    </div>
  );
}
