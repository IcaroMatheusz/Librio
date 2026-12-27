import { MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import type { VolumeCardModel } from "@shared/volumeShelf";

import { useShelfActions } from "../../shelf/actionsContext";
import { collectionPath } from "../../shelf/reading";
import { ProgressBar } from "../../ui/controls";
import { anchorBelow } from "../../ui/styles";
import { Cover } from "../Cover";

/** Volume como um livro deitado na mesa: capa à esquerda, resumo ao lado. */
export function VolumeTile({ card }: { card: VolumeCardModel }) {
  const actions = useShelfActions();
  const { collection, chapterCount, cover, progress = 0 } = card;
  return (
    <article
      className="group/tile relative"
      onContextMenu={(event) => {
        event.preventDefault();
        actions.openCollectionMenu(collection, { x: event.clientX, y: event.clientY });
      }}
    >
      <Link
        to={collectionPath("volume", collection.id)}
        className="flex h-full items-center gap-4 rounded-xl bg-surface p-3 pr-11 transition-colors duration-150 hover:bg-raised"
      >
        <Cover title={collection.title} source={cover} className="w-16" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm leading-snug font-bold">{collection.title}</span>
          <span className="mt-1 block text-xs text-mute">
            {chapterCount} {chapterCount === 1 ? "capítulo" : "capítulos"}
            {progress > 0 && ` · ${progress}%`}
          </span>
          {progress > 0 && <ProgressBar value={progress} className="mt-2.5" />}
        </span>
      </Link>
      <button
        type="button"
        aria-label={`Ações de ${collection.title}`}
        aria-haspopup="menu"
        onClick={(event) => actions.openCollectionMenu(collection, anchorBelow(event.currentTarget))}
        className="absolute top-2.5 right-2 flex size-8 items-center justify-center rounded-lg text-mute hover:bg-hover hover:text-ink"
      >
        <MoreHorizontal aria-hidden="true" size={17} />
      </button>
    </article>
  );
}
