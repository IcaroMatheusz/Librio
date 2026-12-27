import { useState } from "react";
import { newLibraryId, saveCollection } from "@shared/organization";
import type { SeriesSuggestion } from "@shared/seriesSuggestions";

import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, Dialog, Field } from "../../ui/controls";
import { errorText, useToast } from "../../ui/toastContext";
import { Cover } from "../Cover";

const reasons = {
  metadata: "Pelos dados do próprio arquivo",
  filename: "Pelo nome dos arquivos",
  folder: "Pela pasta de origem",
};

/** Conferência depois de importar, ou ao pedir a detecção de séries. */
export function SuggestionReview({ suggestions, added, onClose }: { suggestions: SeriesSuggestion[]; added: ShelfEntry[]; onClose: () => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(() => new Set(suggestions.map(({ signature }) => signature)));
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    setBusy(true);
    try {
      await shelf.organize((data) => {
        for (const suggestion of suggestions) {
          if (!accepted.has(suggestion.signature)) continue;
          const existing = data.groups.find(({ id }) => id === suggestion.id);
          saveCollection(data, {
            ...(existing ?? { id: newLibraryId(), kind: "series" as const }),
            title: existing?.title ?? (titles[suggestion.signature]?.trim() || suggestion.title),
            signature: existing?.signature ?? suggestion.signature,
            members: [...(existing?.members ?? []), ...suggestion.members],
          });
        }
        if (category.trim()) {
          for (const { key } of added) data.edits[key] = { ...data.edits[key], category: category.trim() };
        }
      });
      notify({ text: "Acervo organizado." });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog
      wide={suggestions.length > 0}
      title={added.length ? `${added.length} ${added.length === 1 ? "obra adicionada" : "obras adicionadas"}` : "Séries encontradas"}
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            {added.length ? "Deixar como está" : "Agora não"}
          </Button>
          <Button variant="primary" busy={busy} disabled={accepted.size === 0 && !category.trim()} onClick={() => void save()}>
            Organizar
          </Button>
        </>
      }
    >
      {added.length > 0 && (
        <Field
          label="Categoria (opcional)"
          hint="Os arquivos continuam na pasta original."
          value={category}
          maxLength={100}
          list="import-categories"
          onChange={(event) => setCategory(event.target.value)}
          className="mb-6 max-w-sm"
        />
      )}
      <datalist id="import-categories">
        {shelf.categories.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {suggestions.length > 0 && (
        <>
          <h3 className="mb-1 text-sm font-bold">{added.length ? "Parecem fazer parte de séries" : "Confira antes de agrupar"}</h3>
          <p className="mb-3 text-sm text-mute">Desmarque o que não deve ser agrupado. Os arquivos não são alterados.</p>
          <ul>
            {suggestions.map((suggestion) => {
              const { signature, members, source, id } = suggestion;
              const first = shelf.lookup.get(members[0].work);
              return (
                <li key={signature} className="flex items-center gap-3 border-t border-line py-3">
                  <input
                    type="checkbox"
                    aria-label={`Agrupar ${suggestion.title}`}
                    checked={accepted.has(signature)}
                    onChange={() => {
                      const next = new Set(accepted);
                      if (!next.delete(signature)) next.add(signature);
                      setAccepted(next);
                    }}
                    className="size-4 accent-accent"
                  />
                  <Cover entry={first} className="w-10 rounded-sm" />
                  <div className="min-w-0 flex-1 text-sm">
                    {id ? (
                      <p className="font-semibold">{suggestion.title}</p>
                    ) : (
                      <input
                        aria-label="Nome da série"
                        value={titles[signature] ?? suggestion.title}
                        onChange={(event) => setTitles({ ...titles, [signature]: event.target.value })}
                        className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 font-semibold hover:border-line focus:border-control"
                      />
                    )}
                    <p className="px-1.5 text-[13px] text-mute">
                      {id ? "Acrescentar " : ""}
                      {members.map(({ issue }) => `nº ${issue}`).slice(0, 8).join(", ")}
                      {members.length > 8 ? ` e mais ${members.length - 8}` : ""}. {reasons[source]}.
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}
