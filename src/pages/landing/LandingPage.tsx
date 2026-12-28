import { Link, Navigate } from "react-router-dom";

import zatanna from "../../assets/site/zatanna.webp";
import { BrandLogo } from "../../components/Brand";
import AppPanels, { DownloadLink } from "../../components/site/AppPanels";
import { Wizard } from "../../components/Wizard";
import { useAuth } from "../../contexts/useAuth";
import { useRelease } from "../../hooks/useRelease";
import { RELEASES_URL } from "../../services/releases";

export default function LandingPage() {
  const { accountId, isRecovering } = useAuth();
  const release = useRelease();

  // O link de recuperação pedido pelo app instalado chega na página inicial.
  if (isRecovering) return <Navigate to="/reset-password" replace />;

  return (
    <div className="site" data-librio="dark">
      <title>Librio: livros, quadrinhos e mangás no mesmo lugar</title>
      <a href="#conteudo" className="site-skip">
        Pular para o conteúdo
      </a>
      <header className="site-top">
        <Link to="/">
          <BrandLogo />
        </Link>
        <nav aria-label="Principal">
          <a href="#pc" className="site-wide">
            No computador
          </a>
          <a href="#celular" className="site-wide">
            No celular
          </a>
          {accountId ? (
            <Link to="/library" className="site-enter">
              Minha estante
            </Link>
          ) : (
            <Link to="/login" className="site-enter">
              Entrar
            </Link>
          )}
        </nav>
      </header>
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
      <footer className="site-foot">
        <p>
          {release?.version && <>Versão {release.version}. </>}
          <a href={RELEASES_URL}>Ver o que mudou</a>
        </p>
        <p>Personagens pertencem aos seus autores e editoras. O Librio não tem ligação com eles.</p>
      </footer>
    </div>
  );
}
