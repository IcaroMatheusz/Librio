import { useState } from "react";

import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, Dialog } from "../../ui/controls";
import { errorText, useToast } from "../../ui/toastContext";
import { BannerField, type BannerValue } from "./BannerField";

/** Banner de uma obra: aparece em "Continuar lendo" e no topo da página dela. */
export function BannerEditor({ entry, onClose }: { entry: ShelfEntry; onClose: () => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [draft, setDraft] = useState<BannerValue>({ banner: entry.editorial.banner, bannerFrame: entry.editorial.bannerFrame });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    setBusy(true);
    try {
      await shelf.organize((data) => {
        const { banner: _banner, bannerFrame: _frame, ...rest } = data.edits[entry.key] ?? {};
        void _banner;
        void _frame;
        data.edits[entry.key] = draft.banner ? { ...rest, ...draft } : rest;
      });
      notify({ text: draft.banner ? "Banner salvo." : "Banner removido." });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog
      wide
      title={`Banner de ${entry.title}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" busy={busy} onClick={() => void save()}>
            Salvar
          </Button>
        </>
      }
    >
      <BannerField value={draft} title={entry.title} onChange={setDraft} />
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}
