import { useState } from "react";
import type { Editorial } from "@shared/organization";

import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, Dialog, Field } from "../../ui/controls";
import { errorText, useToast } from "../../ui/toastContext";

const fields = [
  ["author", "Autoria"],
  ["publisher", "Editora"],
  ["category", "Categoria"],
] as const;
type Name = (typeof fields)[number][0];

export function BatchEditor({ entries, onClose }: { entries: ShelfEntry[]; onClose: () => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [enabled, setEnabled] = useState<Partial<Record<Name, boolean>>>({});
  const [values, setValues] = useState<Partial<Record<Name, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const chosen = fields.filter(([name]) => enabled[name]);

  async function save() {
    setBusy(true);
    try {
      await shelf.organize((data) => {
        for (const { key } of entries) {
          const edit: Editorial = { ...data.edits[key] };
          for (const [name] of chosen) edit[name] = values[name]?.trim() ?? "";
          data.edits[key] = edit;
        }
      });
      notify({ text: `${entries.length} ${entries.length === 1 ? "obra atualizada" : "obras atualizadas"}.` });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={`Editar ${entries.length} ${entries.length === 1 ? "obra" : "obras"}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" busy={busy} disabled={chosen.length === 0} onClick={() => void save()}>
            Aplicar
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm leading-relaxed text-mute">
        Marque os campos que devem mudar. Um campo marcado e vazio apaga a informação das obras escolhidas.
      </p>
      <div className="space-y-4">
        {fields.map(([name, label]) => (
          <div key={name} className="flex items-end gap-3">
            <input
              type="checkbox"
              aria-label={`Alterar ${label.toLowerCase()}`}
              checked={enabled[name] ?? false}
              onChange={(event) => setEnabled({ ...enabled, [name]: event.target.checked })}
              className="mb-3 size-4 accent-accent"
            />
            <Field
              label={label}
              value={values[name] ?? ""}
              maxLength={160}
              onChange={(event) => {
                setValues({ ...values, [name]: event.target.value });
                setEnabled({ ...enabled, [name]: true });
              }}
              className="flex-1"
            />
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}
