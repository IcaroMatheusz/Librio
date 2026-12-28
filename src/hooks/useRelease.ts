import { useEffect, useState } from "react";

import { latestRelease, type Release } from "../services/releases";

/** Links da última versão. Sem resposta do GitHub, o botão do Windows leva à página de versões. */
export function useRelease() {
  const [release, setRelease] = useState<Release>();
  useEffect(() => {
    const controller = new AbortController();
    latestRelease(controller.signal).then(setRelease, () => undefined);
    return () => controller.abort();
  }, []);
  return release;
}
