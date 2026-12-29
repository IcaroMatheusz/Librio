import { useState } from "react";
import { BookmarkCheck, Pencil, Trash2 } from "lucide-react";
import { filterMarks, markFilters, putMark, type MarkFilter, type TextMark } from "@shared/notebook";

import { IconButton, Segmented } from "../ui/controls";
import { NoteForm } from "./Forms";
import { swatches } from "./markColors";
import type { NotebookAccess } from "./useNotebook";

/** Grifos, notas e trechos salvos, na ordem do livro. Um clique leva à passagem. */
export function MarksList({ access, help, onOpen }: { access: NotebookAccess; help: string; onOpen?: (mark: TextMark) => void }) {
  const [filter, setFilter] = useState<MarkFilter>("all");
  const [editing, setEditing] = useState<TextMark>();
  const { marks } = access.notebook;
  const shown = filterMarks(marks, filter);
  if (marks.length === 0) return <p className="max-w-prose text-sm leading-relaxed text-mute">{help}</p>;
  return (
    <>
      <Segmented label="Mostrar" value={filter} options={markFilters} onChange={setFilter} className="max-w-full overflow-x-auto" />
      {shown.length === 0 && <p className="mt-4 text-sm text-mute">Nada aqui por enquanto.</p>}
      <ul className="mt-3 divide-y divide-line">
        {shown.map((mark) => (
          <li key={mark.id} className="flex items-start gap-2 py-3">
            <button
              type="button"
              disabled={!onOpen}
              title={onOpen ? "Ir para a passagem" : undefined}
              onClick={() => onOpen?.(mark)}
              className="group min-w-0 flex-1 rounded-md text-left"
            >
              <span className="flex items-center gap-1.5 text-xs text-mute">
                {mark.color && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: swatches[mark.color] }} />}
                {mark.sentence && <BookmarkCheck aria-hidden="true" size={13} className="shrink-0" />}
                <span className="truncate">{mark.where}</span>
              </span>
              <span className="mt-1 line-clamp-4 block text-[15px] leading-relaxed text-soft group-enabled:group-hover:text-ink">{mark.quote}</span>
              {mark.note && <span className="mt-1.5 block text-sm leading-relaxed font-medium whitespace-pre-line text-ink">{mark.note}</span>}
            </button>
            <IconButton label={mark.note ? "Editar nota" : "Adicionar nota"} icon={Pencil} onClick={() => setEditing(mark)} />
            <IconButton label="Remover trecho" icon={Trash2} onClick={() => void access.remove("marks", mark.id, "Trecho removido.")} />
          </li>
        ))}
      </ul>
      {editing && (
        <NoteForm
          quote={editing.quote}
          note={editing.note}
          onClose={() => setEditing(undefined)}
          onSave={(note) => access.change((notebook) => putMark(notebook, { ...editing, note }))}
        />
      )}
    </>
  );
}
