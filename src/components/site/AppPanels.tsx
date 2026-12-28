import type { ReactNode } from "react";
import { Monitor, Smartphone } from "lucide-react";

import appPhone from "../../assets/site/app-celular.webp";
import appDesktop from "../../assets/site/app-desktop.webp";
import flash from "../../assets/site/flash.webp";
import spawn from "../../assets/site/spawn.webp";
import { LATEST_APK_URL, VERSIONS_PATH, type Release } from "../../services/releases";
import "./site.css";

export function DownloadLink({ release, app }: { release?: Release; app: "desktop" | "android" }) {
  const Icon = app === "desktop" ? Monitor : Smartphone;
  return (
    <a href={release?.[app] ?? (app === "android" ? LATEST_APK_URL : VERSIONS_PATH)} className={`site-button ${app === "desktop" ? "site-lilac" : "site-gold"}`}>
      <Icon aria-hidden="true" size={20} />
      Baixar para {app === "desktop" ? "Windows" : "Android"}
    </a>
  );
}

function Panel({ id, tone, title, lead, points, action, children }: { id: string; tone: string; title: ReactNode; lead: string; points: string[]; action: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className={`site-panel ${tone}`}>
      <div className="site-stage">{children}</div>
      <div className="site-copy">
        <h2 id={`${id}-titulo`}>{title}</h2>
        <p>{lead}</p>
        <ul>
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        {action}
      </div>
    </section>
  );
}

/** Os dois aplicativos, usados na apresentação e na página de download do site. */
export default function AppPanels({ release }: { release?: Release }) {
  return (
    <div className="site-panels">
      <Panel
        id="pc"
        tone="site-violet"
        title={
          <>
            Librio no PC. <span>Sua estante sem limites.</span>
          </>
        }
        lead="Leia a coleção que já está no computador e também a que você guardou na nuvem."
        points={["Abre direto das suas pastas, até sem conta", "Página dupla, modo mangá e tela cheia", "Atualiza sozinho a cada versão"]}
        action={<DownloadLink release={release} app="desktop" />}
      >
        <img src={appDesktop} alt="Estante do Librio aberta no Windows" width={1440} height={900} loading="lazy" className="site-window" />
        <img src={spawn} alt="Spawn, de capa vermelha aberta" width={900} height={953} loading="lazy" className="site-spawn" />
      </Panel>
      <Panel
        id="celular"
        tone="site-ember"
        title={
          <>
            Librio no bolso. <span>Suas histórias onde estiver.</span>
          </>
        }
        lead="Livros, quadrinhos e mangás no celular, na mesma página em que você parou no computador."
        points={["Lê sem internet o que já está no aparelho", "Abre PDF, EPUB, CBR e CBZ", "Sincroniza a leitura com a sua conta"]}
        action={<DownloadLink release={release} app="android" />}
      >
        <img src={appPhone} alt="Estante do Librio aberta no Android" width={620} height={1344} loading="lazy" className="site-phone" />
        <img src={flash} alt="Flash correndo, envolto em raios" width={822} height={1685} loading="lazy" className="site-flash" />
      </Panel>
    </div>
  );
}
