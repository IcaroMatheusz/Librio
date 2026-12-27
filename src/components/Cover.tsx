import { useState } from "react";
import type { Editorial } from "@shared/organization";

import { useArt } from "../shelf/art";

interface CoverProps {
  entry?: { title: string; format?: string; cover?: string; editorial?: Editorial };
  title?: string;
  source?: string;
  className?: string;
}

const spines = ["#32274F", "#2B1F24", "#223049", "#3B2A3F", "#25353A"];

/** Capa da obra, com uma lombada tipográfica quando não há imagem. */
export function Cover({ entry, title = entry?.title ?? "", source = entry?.cover, className = "" }: CoverProps) {
  const url = useArt(source);
  const [failed, setFailed] = useState<string>();
  const usable = url && url !== failed;
  const shade = spines[[...title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % spines.length];
  return (
    <span
      className={`relative block aspect-2/3 shrink-0 overflow-hidden rounded-md ${className}`}
      style={{ background: shade }}
    >
      {usable ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(url)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className="flex size-full flex-col justify-between p-[9%] text-left text-white">
          <span className="line-clamp-5 text-[clamp(0.7rem,1vw,0.95rem)] leading-tight font-bold break-words">{title}</span>
          <span className="text-[0.65rem] font-semibold text-white/70">{entry?.format?.toUpperCase() ?? "Librio"}</span>
        </span>
      )}
    </span>
  );
}
