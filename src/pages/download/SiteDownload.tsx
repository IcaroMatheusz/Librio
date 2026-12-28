import { Link } from "react-router-dom";

import AppPanels from "../../components/site/AppPanels";
import { useRelease } from "../../hooks/useRelease";
import { VERSIONS_PATH } from "../../services/releases";

export default function SiteDownload() {
  const release = useRelease();
  return (
    <div className="mx-auto max-w-[80rem] px-4 pt-8 pb-16 sm:px-7">
      <h1 className="text-2xl font-extrabold tracking-tight">Leve o Librio com você</h1>
      <p className="mt-2 max-w-[60ch] text-soft">
        Entre com a mesma conta e ligue “Sincronizar a leitura” nos dois aparelhos.
        {release?.version && ` Versão ${release.version}.`}{" "}
        <Link to={VERSIONS_PATH} className="font-semibold text-accent-text underline underline-offset-4">
          Ver o que mudou
        </Link>
      </p>
      <AppPanels release={release} />
    </div>
  );
}
