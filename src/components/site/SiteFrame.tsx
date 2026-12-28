import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../../contexts/useAuth";
import { BrandLogo } from "../Brand";
import "./site.css";

/** Topo das páginas abertas do site. `children` são os atalhos da própria página. */
export function SiteTop({ children }: { children?: ReactNode }) {
  const { accountId } = useAuth();
  return (
    <>
      <a href="#conteudo" className="site-skip">
        Pular para o conteúdo
      </a>
      <header className="site-top">
        <Link to="/" onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}>
          <BrandLogo />
        </Link>
        <nav aria-label="Principal">
          {children}
          <Link to={accountId ? "/library" : "/login"} className="site-enter">
            {accountId ? "Minha estante" : "Entrar"}
          </Link>
        </nav>
      </header>
    </>
  );
}

export function SiteFoot({ children }: { children: ReactNode }) {
  return (
    <footer className="site-foot">
      <p>{children}</p>
      <p>Personagens pertencem aos seus autores e editoras. O Librio não tem ligação com eles.</p>
    </footer>
  );
}
