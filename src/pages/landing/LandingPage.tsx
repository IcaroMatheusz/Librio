import { Link, Navigate } from "react-router-dom";

import zatanna from "../../assets/site/zatanna.webp";
import AppPanels, { DownloadLink } from "../../components/site/AppPanels";
import { SiteFoot, SiteTop } from "../../components/site/SiteFrame";
import { Wizard } from "../../components/Wizard";
import { useAuth } from "../../contexts/useAuth";
import { useRelease } from "../../hooks/useRelease";
import { VERSIONS_PATH } from "../../services/releases";

export default function LandingPage() {
  const { accountId, isRecovering } = useAuth();
  const release = useRelease();

  // O link de recuperação pedido pelo app instalado chega na página inicial.
  if (isRecovering) return <Navigate to="/reset-password" replace />;

  return (
    <div className="site" data-librio="dark">
      <title>Librio: livros, quadrinhos e mangás no mesmo lugar</title>
      <SiteTop>
        <a href="#pc" className="site-wide">
          No computador
        </a>
        <a href="#celular" className="site-wide">
          No celular
        </a>
        <Link to={VERSIONS_PATH} className="site-wide">
          Novidades
        </Link>
      </SiteTop>
      <main id="conteudo" tabIndex={-1}>
        <section className="site-panel site-hero" aria-labelledby="inicio-titulo">
          <div className="site-copy">
            <h1 id="inicio-titulo">
              Um cantinho só seu <span>para guardar histórias.</span>
            </h1>
            <p>Livros, quadrinhos e mangás em um só lugar, sempre abertos na página em que você parou.</p>
            <div className="site-actions">
              <DownloadLink release={release} app="desktop" />
              <DownloadLink release={release} app="android" />
            </div>
          </div>
          <div className="site-stage">
            <img
              src={zatanna}
              alt="Zatanna de cartola, voando com a varinha e deixando um rastro de estrelas"
              width={1500}
              height={1722}
              fetchPriority="high"
              className="site-zatanna"
            />
          </div>
        </section>
        <AppPanels release={release} />
        <section className="site-web" aria-labelledby="web-titulo">
          <Wizard mood="reading" className="site-wizard" />
          <div>
            <h2 id="web-titulo">Sem instalar nada agora?</h2>
            <p>O que você guardou na nuvem também abre no navegador.</p>
          </div>
          <Link to={accountId ? "/library" : "/register"} className="site-button site-plain">
            {accountId ? "Abrir minha estante" : "Criar minha conta"}
          </Link>
        </section>
      </main>
      <SiteFoot>
        {release?.version && <>Versão {release.version}. </>}
        <Link to={VERSIONS_PATH}>Ver o que mudou</Link>
      </SiteFoot>
    </div>
  );
}
