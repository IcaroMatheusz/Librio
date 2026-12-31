import { useState } from "react";

import { useArt } from "../../shelf/art";

/** A logo no lugar do título. Sem logo, ou se ela não abrir, fica o texto. */
export function TitleLogo({ source, title, className }: { source?: string; title: string; className: string }) {
  const url = useArt(source);
  const [failed, setFailed] = useState<string>();
  if (!url || failed === url) return title;
  return (
    <img
      src={url}
      alt={title}
      onError={() => setFailed(url)}
      className={`block object-contain object-left drop-shadow-[0_2px_10px_rgb(0_0_0/0.55)] ${className}`}
    />
  );
}
