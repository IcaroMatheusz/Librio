import { useEffect, useRef, useState } from "react";
import { Crop, Trash2 } from "lucide-react";

import { saveLogo } from "../../shelf/art";
import { readCover } from "../../shelf/bookArt";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button } from "../../ui/controls";
import { errorText } from "../../ui/toastContext";
import { ImagePicker } from "./ImagePicker";
import { LogoCutter } from "./LogoCutter";
import { TitleLogo } from "./TitleLogo";

/** Logo da obra, mostrada no lugar do título sobre o banner. */
export function LogoField({ value, title, entry, onChange }: { value?: string; title: string; entry?: ShelfEntry; onChange: (logo: string | undefined) => void }) {
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<string>();
  const [cover, setCover] = useState<Blob>();
  const [error, setError] = useState<string>();
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await task();
    } catch (failure) {
      if (alive.current) setError(errorText(failure));
    } finally {
      if (alive.current) {
        setBusy(false);
        setStage(undefined);
      }
    }
  }
  const use = (image: Blob) =>
    run(async () => {
      const logo = await saveLogo(image);
      if (!alive.current) return;
      onChange(logo);
      setCover(undefined);
    });

  return (
    <div>
      <div className="flex min-h-28 items-center rounded-xl bg-[linear-gradient(115deg,#211D30,#32274F_65%,#2B1F24)] px-6 py-4 text-white">
        {value ? (
          <TitleLogo source={value} title={title} className="max-h-24 max-w-[min(100%,20rem)]" />
        ) : (
          <p className="text-sm text-slate-200">Sem logo. O título aparece escrito.</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <ImagePicker label={value ? "Trocar logo" : "Escolher logo"} busy={busy} onPick={(file) => void use(file)} />
        {entry && (
          <Button
            icon={Crop}
            busy={busy}
            aria-expanded={Boolean(cover)}
            onClick={() =>
              cover
                ? setCover(undefined)
                : void run(async () => {
                    const image = await readCover(entry, (text) => alive.current && setStage(text));
                    if (alive.current) setCover(image);
                  })
            }
          >
            Recortar da capa
          </Button>
        )}
        {value && (
          <Button variant="quiet" icon={Trash2} onClick={() => onChange(undefined)}>
            Remover logo
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-mute">PNG com fundo transparente fica melhor.</p>
      {stage && <p role="status" className="mt-2 text-sm text-soft">{stage}…</p>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {cover && <LogoCutter cover={cover} busy={busy} onCut={(image) => void use(image)} />}
    </div>
  );
}
