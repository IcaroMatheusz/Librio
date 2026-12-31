import { useState } from "react";

import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, Dialog } from "../../ui/controls";
import { errorText, useToast } from "../../ui/toastContext";
import { canRead } from "../../shelf/reading";
import { BannerField, type BannerValue } from "./BannerField";
import { LogoField } from "./LogoField";

/** Banner e logo de uma obra: aparecem em "Continuar lendo" e no topo da página dela. */
export function BannerEditor({ entry, onClose }: { entry: ShelfEntry; onClose: () => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [draft, setDraft] = useState<BannerValue>({ banner: entry.editorial.banner, bannerFrame: entry.editorial.bannerFrame });
  const [logo, setLogo] = useState(entry.editorial.logo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function save() {
    setBusy(true);
    try {
      await shelf.organize((data) => {
        const { banner: _banner, bannerFrame: _frame, logo: _logo, ...rest } = data.edits[entry.key] ?? {};
        void _banner;
        void _frame;
        void _logo;
        data.edits[entry.key] = { ...rest, ...(draft.banner && draft), ...(logo && { logo }) };
      });
      notify({ text: "Aparência salva." });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog
      wide
      title={`Banner e logo de ${entry.title}`}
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
      <h3 className="mb-2 text-sm font-bold">Banner</h3>
      <BannerField value={draft} title={entry.title} entry={canRead(entry) ? entry : undefined} onChange={setDraft} />
      <h3 className="mt-6 mb-2 text-sm font-bold">Logo</h3>
      <LogoField value={logo} title={entry.title} entry={canRead(entry) ? entry : undefined} onChange={setLogo} />
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}
