import { useState } from "react";
import { textSupport, type TextMark } from "@shared/notebook";

import { Segmented } from "../ui/controls";
import { CharactersList } from "./CharactersList";
import { MapsPanel } from "./Maps";
import { MarksList } from "./MarksList";
import type { NotebookAccess } from "./useNotebook";

export type NotebookTab = "marks" | "characters" | "maps";

/** Tudo o que o leitor guardou sobre uma obra. No leitor, os mapas têm botão próprio. */
export function NotebookPanel({
  access,
  format,
  initial = "marks",
  maps,
  since,
  onOpen,
}: {
  access: NotebookAccess;
  format: string;
  initial?: NotebookTab;
  maps?: boolean;
  since?: string;
  onOpen?: (mark: TextMark) => void;
}) {
  const [tab, setTab] = useState(initial);
  const { notebook } = access;
  const support = textSupport(format);
  const count = (label: string, items: unknown[]) => (items.length ? `${label} (${items.length})` : label);
  return (
    <>
      <div className="mb-4">
      <Segmented<NotebookTab>
        label="Anotações"
        value={tab}
        onChange={setTab}
        className="max-w-full overflow-x-auto"
        options={[
          { value: "marks", label: count("Trechos", notebook.marks) },
          { value: "characters", label: count("Personagens", notebook.characters) },
          ...(maps ? [{ value: "maps" as const, label: count("Mapas", notebook.maps) }] : []),
        ]}
      />
      </div>
      {tab === "marks" && <MarksList access={access} help={support.explanation} onOpen={onOpen} />}
      {tab === "characters" && <CharactersList access={access} since={since} underlined={support.selectable} />}
      {tab === "maps" && <MapsPanel access={access} />}
    </>
  );
}
