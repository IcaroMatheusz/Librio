import { useEffect, useState } from "react";

import { suggestBanners, type BannerSuggestion } from "../../shelf/bookArt";
import type { ShelfEntry } from "../../shelf/shelfData";
import { ProgressBar } from "../../ui/controls";
import { errorText } from "../../ui/toastContext";

type Item = BannerSuggestion & { url: string };

/** Recortes prontos da própria obra. O arquivo só é aberto quando o leitor pede. */
export function BookArtPicker({ entry, busy, onPick }: { entry: ShelfEntry; busy: boolean; onPick: (suggestion: BannerSuggestion) => void }) {
  const [stage, setStage] = useState<{ text: string; percent: number | null }>({ text: "Abrindo o arquivo", percent: null });
  const [items, setItems] = useState<Item[]>();
  const [error, setError] = useState<string>();
  // A obra é a do momento em que o painel abriu, mesmo que a estante se atualize.
  const [work] = useState(entry);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const urls: string[] = [];
    void suggestBanners(work, signal, (text, percent) => {
      if (!signal.aborted) setStage({ text, percent });
    }).then(
      (found) => {
        if (signal.aborted) return;
        setItems(
          found.map((item) => {
            const url = URL.createObjectURL(item.preview);
            urls.push(url);
            return { ...item, url };
          }),
        );
      },
      (failure) => {
        if (!signal.aborted) setError(errorText(failure));
      },
    );
    return () => {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [work]);

  return (
    <section aria-label="Arte da obra" className="mt-4 border-t border-line pt-4">
      {error ? (
        <p role="alert" className="text-sm text-danger">{error}</p>
      ) : !items ? (
        <div role="status" className="text-sm text-soft">
          {stage.text}…{stage.percent !== null && <ProgressBar value={stage.percent} className="mt-2" />}
        </div>
      ) : items.length === 0 ? (
        <p className="text-sm text-mute">Esta obra não tem imagens que sirvam de banner. Escolha uma imagem sua.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-soft">Escolha um recorte. Depois dá para ajustar o enquadramento.</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {items.map((item, index) => (
              <li key={item.url}>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Usar ${item.label} como banner, opção ${index + 1}`}
                  onClick={() => onPick(item)}
                  className="group block w-full text-left disabled:opacity-50"
                >
                  <img src={item.url} alt="" className="aspect-[17/4] w-full rounded-lg object-cover outline-accent group-hover:outline-2" />
                  <span className="mt-1 block text-xs text-mute">{item.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
