import { useState, type FormEvent } from "react";
import { BookSearch, RotateCcw } from "lucide-react";
import type { Editorial } from "@shared/organization";

import { updateBookAuthor, renameBook, uploadBookCover } from "../../services/booksService";
import { prepareManualBookCover } from "../../services/coverPreviewService";
import { removeLocalBookCover, saveLocalBookCover } from "../../services/localBooksService";
import { saveLocalMetadata, type ShelfEntry } from "../../shelf/shelfData";
import { useShelf } from "../../shelf/shelfContext";
import { Button, Dialog, Field, TextArea } from "../../ui/controls";
import { errorText, useToast } from "../../ui/toastContext";
import { Cover } from "../Cover";
import { BibliographyPicker } from "./BibliographyPicker";
import { ImagePicker } from "./ImagePicker";

export function WorkEditor({ entry, onClose }: { entry: ShelfEntry; onClose: () => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [draft, setDraft] = useState<Editorial>({ ...entry.editorial, cover: entry.cover });
  const [searching, setSearching] = useState(false);
  const [coverFile, setCoverFile] = useState<{ file: File; url: string }>();
  const [restoreCover, setRestoreCover] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = (field: keyof Editorial) => (event: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));

  async function save(event: FormEvent) {
    event.preventDefault();
    const title = draft.title?.trim();
    if (!title) {
      setError("Informe um título para a obra.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const author = draft.author?.trim() ?? "";
      // Título e autoria acompanham a conta, para o celular mostrar os mesmos dados.
      if (entry.cloud && title !== entry.cloud.title) await renameBook(entry.cloud.id, title);
      if (entry.cloud && author && author !== entry.cloud.author) await updateBookAuthor(entry.cloud.id, author);

      let cover = shelf.organization.edits[entry.key]?.cover;
      if (coverFile) {
        if (entry.cloud) await uploadBookCover(entry.cloud.id, coverFile.file);
        if (entry.device) await saveLocalBookCover(entry.device.id, await prepareManualBookCover(coverFile.file));
        cover = undefined;
      } else if (restoreCover) {
        cover = undefined;
        if (entry.device) {
          await removeLocalBookCover(entry.device.id);
          await saveLocalMetadata(entry.device.id, undefined);
        }
      } else if (draft.cover !== entry.cover) cover = draft.cover;

      await shelf.organize((data) => {
        const { cover: _shown, ...fields } = draft;
        void _shown;
        const next: Editorial = { ...data.edits[entry.key], ...fields, title, author };
        for (const [key, value] of Object.entries(next)) {
          if (typeof value === "string") Object.assign(next, { [key]: value.trim() });
        }
        if (!next.category) delete next.category;
        if (cover) next.cover = cover;
        else delete next.cover;
        data.edits[entry.key] = next;
      });
      if (entry.cloud) void shelf.refresh();
      notify({ text: "Informações salvas." });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  if (searching) {
    return (
      <Dialog title="Buscar dados da obra" onClose={() => setSearching(false)}>
        <BibliographyPicker
          current={draft}
          onCancel={() => setSearching(false)}
          onApply={(next) => {
            setDraft(next);
            if (next.cover !== draft.cover) setCoverFile(undefined);
            setSearching(false);
          }}
        />
      </Dialog>
    );
  }

  return (
    <Dialog
      wide
      title="Editar obra"
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="work-editor" variant="primary" busy={busy}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="work-editor" onSubmit={(event) => void save(event)} className="grid gap-6 sm:grid-cols-[9.5rem_1fr]">
        <div className="flex flex-col items-start gap-2">
          <Cover title={draft.title} source={restoreCover ? undefined : (coverFile?.url ?? draft.cover)} className="w-38" />
          <ImagePicker
            label="Trocar capa"
            onPick={(file) => {
              setRestoreCover(false);
              setCoverFile({ file, url: URL.createObjectURL(file) });
            }}
          />
          {entry.device && !restoreCover && (
            <Button
              variant="quiet"
              icon={RotateCcw}
              onClick={() => {
                setCoverFile(undefined);
                setRestoreCover(true);
              }}
            >
              Capa original
            </Button>
          )}
        </div>
        <div className="space-y-4">
          <Button icon={BookSearch} onClick={() => setSearching(true)}>
            Buscar na Open Library
          </Button>
          <Field label="Título" value={draft.title ?? ""} maxLength={200} required onChange={set("title")} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Autoria" value={draft.author ?? ""} maxLength={160} onChange={set("author")} />
            <Field label="Ilustração" value={draft.illustrator ?? ""} maxLength={160} onChange={set("illustrator")} />
            <Field label="Editora" value={draft.publisher ?? ""} maxLength={160} onChange={set("publisher")} />
            <Field label="Ano" value={draft.year ?? ""} inputMode="numeric" maxLength={4} onChange={set("year")} />
            <Field label="Categoria" value={draft.category ?? ""} maxLength={100} list="librio-categories" onChange={set("category")} />
          </div>
          <datalist id="librio-categories">
            {shelf.categories.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <TextArea
            label="Descrição"
            value={draft.description ?? ""}
            maxLength={4000}
            onChange={(description) => setDraft((current) => ({ ...current, description }))}
          />
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
      </form>
    </Dialog>
  );
}
