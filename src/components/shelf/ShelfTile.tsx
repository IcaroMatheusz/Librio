import { Check, Cloud, FileQuestion, Layers, MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import type { Collection } from "@shared/organization";
import { readingStatus } from "@shared/libraryEntries";

import { useShelfActions } from "../../shelf/actionsContext";
import { collectionPath, workPath } from "../../shelf/reading";
import type { ShelfEntry } from "../../shelf/shelfData";
import { ProgressBar } from "../../ui/controls";
import { anchorBelow, type MenuAnchor } from "../../ui/styles";
import { Cover } from "../Cover";

interface ShelfTileProps {
  entry: ShelfEntry;
  group?: Collection;
  selecting?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  label?: string;
  to?: string;
}

export function ShelfTile({ entry, group, selecting, selected, onSelect, label, to }: ShelfTileProps) {
  const actions = useShelfActions();
  const { percent } = entry.checkpoint;
  const status = readingStatus(entry.checkpoint);
  const missing = !group && entry.device && !entry.device.available && !entry.offline;
  const openMenu = (anchor: MenuAnchor) =>
    group ? actions.openCollectionMenu(group, anchor) : actions.openWorkMenu(entry, anchor);

  const content = (
    <>
      <span className="relative block">
        {group && (
          <>
            <span aria-hidden="true" className="absolute inset-x-[7%] -top-1.5 h-3 rounded-t-md bg-control/35" />
            <span aria-hidden="true" className="absolute inset-x-[3.5%] -top-[3px] h-3 rounded-t-md bg-control/60" />
          </>
        )}
        <Cover
          entry={entry}
          className={`w-full transition-transform duration-200 ease-out group-hover/tile:-translate-y-1 ${missing ? "opacity-45" : ""} ${
            selected ? "outline-4 -outline-offset-4 outline-accent" : ""
          }`}
        />
        {selecting && !group && (
          <span
            className={`absolute top-2 left-2 flex size-6 items-center justify-center rounded-full border-2 ${
              selected ? "border-accent bg-accent text-on-accent" : "border-white bg-black/55"
            }`}
          >
            {selected && <Check aria-hidden="true" size={14} strokeWidth={3} />}
          </span>
        )}
      </span>
      {status === "reading" ? (
        <ProgressBar value={percent} label={`${percent}% lido`} className="mt-2" />
      ) : (
        <span className="mt-2 block h-1" />
      )}
      <span className="mt-1.5 line-clamp-2 block text-[13px] leading-snug font-semibold text-ink">
        {label && <span className="text-mute">{label} </span>}
        {entry.title}
      </span>
      <span className="mt-0.5 flex min-h-4 items-center gap-1.5 text-xs text-mute">
        {group ? (
          <>
            <Layers aria-hidden="true" size={13} />
            {group.members.length} {group.members.length === 1 ? "edição" : "edições"}
          </>
        ) : missing ? (
          <>
            <FileQuestion aria-hidden="true" size={13} />
            Arquivo não encontrado
          </>
        ) : (
          <>
            {status === "completed" ? (
              <span className="flex items-center gap-1 text-good">
                <Check aria-hidden="true" size={13} />
                Lida
              </span>
            ) : (
              <span className="truncate">{entry.detail || entry.format.toUpperCase()}</span>
            )}
            {!entry.offline && <Cloud aria-label="Na nuvem" size={13} className="ml-auto shrink-0" />}
          </>
        )}
      </span>
    </>
  );

  return (
    <article
      className="group/tile relative"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 260px" }}
      onContextMenu={(event) => {
        event.preventDefault();
        openMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      {selecting && !group ? (
        <button type="button" aria-pressed={selected} onClick={onSelect} className="block w-full pt-1.5 text-left">
          {content}
        </button>
      ) : (
        <Link to={to ?? (group ? collectionPath(group.kind, group.id) : workPath(entry.key))} className="block rounded-lg pt-1.5">
          {content}
        </Link>
      )}
      {!selecting && (
        <button
          type="button"
          aria-label={`Ações de ${entry.title}`}
          aria-haspopup="menu"
          onClick={(event) => openMenu(anchorBelow(event.currentTarget))}
          className="absolute top-3.5 right-2 flex size-8 items-center justify-center rounded-lg bg-[#171a27]/85 text-white opacity-0 transition-opacity duration-150 group-hover/tile:opacity-100 hover:bg-[#171a27] focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <MoreHorizontal aria-hidden="true" size={17} />
        </button>
      )}
    </article>
  );
}
