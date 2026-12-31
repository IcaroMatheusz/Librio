import { useEffect, useRef, useState } from "react";
import { BookImage, ExternalLink, Search, Trash2 } from "lucide-react";
import { bannerFits, bannerFrame, bannerMaxZoom, bannerMinimum, type BannerFrame } from "@shared/bannerFraming";
import { mangaSearchTitle, searchMangaBanners, type MangaBanner } from "@shared/mangaBanners";

import { saveBanner, useArt } from "../../shelf/art";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, Field } from "../../ui/controls";
import { errorText } from "../../ui/toastContext";
import { BannerImage } from "./Banner";
import { BookArtPicker } from "./BookArtPicker";
import { ImagePicker } from "./ImagePicker";

export interface BannerValue {
  banner?: string;
  bannerFrame?: BannerFrame;
}

const minimum = `${bannerMinimum.width} × ${bannerMinimum.height} px`;

/** Escolher, enquadrar, trocar e remover o banner de uma obra ou coleção. */
export function BannerField({ value, title, entry, onChange }: { value: BannerValue; title: string; /** Obra de onde sai a arte. */ entry?: ShelfEntry; onChange: (value: BannerValue) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [panel, setPanel] = useState<"art" | "manga">();
  const toggle = (next: "art" | "manga") => setPanel(panel === next ? undefined : next);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function use(load: () => Promise<Blob>, frame = bannerFrame()) {
    setBusy(true);
    setError(undefined);
    try {
      const banner = await saveBanner(await load());
      if (!alive.current) return;
      onChange({ banner, bannerFrame: frame });
      setPanel(undefined);
    } catch (failure) {
      if (alive.current) setError(errorText(failure));
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <div>
      {value.banner ? (
        <BannerFramer source={value.banner} frame={bannerFrame(value.bannerFrame)} onChange={(frame) => onChange({ ...value, bannerFrame: frame })} />
      ) : (
        <p className="flex aspect-[17/4] items-center justify-center rounded-xl bg-canvas px-6 text-center text-sm text-mute">
          Sem banner. O card usa o fundo do Librio.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <ImagePicker label={value.banner ? "Trocar imagem" : "Escolher imagem"} busy={busy} onPick={(file) => void use(async () => file)} />
        {entry && (
          <Button icon={BookImage} aria-expanded={panel === "art"} onClick={() => toggle("art")}>
            Usar arte da obra
          </Button>
        )}
        <Button icon={Search} aria-expanded={panel === "manga"} onClick={() => toggle("manga")}>
          Buscar banner de mangá
        </Button>
        {value.banner && (
          <Button variant="quiet" icon={Trash2} onClick={() => onChange({})}>
            Remover banner
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-mute">Imagens a partir de {minimum}, para não perder nitidez no card.</p>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {panel === "art" && entry && (
        <BookArtPicker key={entry.key} entry={entry} busy={busy} onPick={({ image, frame }) => void use(async () => image, frame)} />
      )}
      {panel === "manga" && (
        <MangaBannerSearch
          title={title}
          busy={busy}
          onPick={(image) =>
            void use(async () => {
              const response = await fetch(image, { referrerPolicy: "no-referrer" }).catch(() => undefined);
              if (!response?.ok) throw new Error("Não foi possível baixar este banner. Confira sua conexão.");
              return response.blob();
            })
          }
        />
      )}
    </div>
  );
}

/** Prévia que se arrasta com o mouse; os controles abaixo fazem o mesmo pelo teclado. */
function BannerFramer({ source, frame, onChange }: { source: string; frame: BannerFrame; onChange: (frame: BannerFrame) => void }) {
  const url = useArt(source);
  const [size, setSize] = useState<{ url: string; width: number; height: number }>();
  const drag = useRef<{ x: number; y: number; frame: BannerFrame }>(undefined);
  useEffect(() => {
    if (!url) return;
    const image = new Image();
    image.onload = () => setSize({ url, width: image.naturalWidth, height: image.naturalHeight });
    image.src = url;
  }, [url]);
  const known = size?.url === url ? size : undefined;
  // Banners guardados antes do limite continuam com o zoom que já tinham.
  const maxZoom = Math.max(frame.zoom, known ? bannerMaxZoom(known.width, known.height) : 1);
  const set = (change: Partial<BannerFrame>) => onChange(bannerFrame({ ...frame, ...change }));

  return (
    <>
      <div
        className="aspect-[17/4] cursor-grab touch-none overflow-hidden rounded-xl bg-canvas select-none active:cursor-grabbing"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, frame };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || !known) return;
          const box = event.currentTarget.getBoundingClientRect();
          const scale = Math.max(box.width / known.width, box.height / known.height) * start.frame.zoom;
          const travelX = known.width * scale - box.width;
          const travelY = known.height * scale - box.height;
          set({
            x: travelX > 1 ? start.frame.x - (event.clientX - start.x) / travelX : start.frame.x,
            y: travelY > 1 ? start.frame.y - (event.clientY - start.y) / travelY : start.frame.y,
          });
        }}
        onPointerUp={() => (drag.current = undefined)}
        onPointerCancel={() => (drag.current = undefined)}
      >
        <BannerImage source={source} frame={frame} className="pointer-events-none" />
      </div>
      <div className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-3">
        {(
          [
            ["x", "Horizontal", 0, 1],
            ["y", "Vertical", 0, 1],
            ["zoom", "Zoom", 1, maxZoom],
          ] as const
        ).map(([name, label, min, max]) => (
          <label key={name} className="text-[13px] font-semibold text-soft">
            {label}
            <input
              type="range"
              min={min}
              max={max}
              step={0.01}
              value={frame[name]}
              disabled={max <= min}
              title={max <= min ? "A imagem já está no tamanho máximo sem perder nitidez" : undefined}
              onChange={(event) => set({ [name]: Number(event.target.value) })}
              className="mt-1 w-full accent-accent disabled:opacity-40"
            />
          </label>
        ))}
      </div>
    </>
  );
}

function MangaBannerSearch({ title, busy, onPick }: { title: string; busy: boolean; onPick: (image: string) => void }) {
  const [query, setQuery] = useState(() => mangaSearchTitle(title));
  const [found, setFound] = useState<MangaBanner[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController>(undefined);
  useEffect(() => () => request.current?.abort(), []);

  async function search() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(undefined);
    try {
      const results = await searchMangaBanners(query, controller.signal);
      if (!controller.signal.aborted) setFound(results);
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorText(failure));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <section aria-label="Buscar banner de mangá" className="mt-4 space-y-3 border-t border-line pt-4">
      <div className="flex items-end gap-2">
        <Field
          label="Título no AniList"
          value={query}
          maxLength={120}
          className="flex-1"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void search();
          }}
        />
        <Button variant="primary" icon={Search} busy={loading} disabled={query.trim().length < 2} onClick={() => void search()} className="h-10">
          Buscar
        </Button>
      </div>
      <p className="text-xs text-mute">O AniList só tem mangás e recebe apenas o título acima. Para livros e outros quadrinhos, escolha uma imagem sua.</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {found?.length === 0 && <p className="text-sm text-mute">Nenhum banner encontrado. Tente o título original.</p>}
      <ul className="space-y-3">
        {found?.map((item) => (
          <BannerResult key={item.id} item={item} busy={busy} onPick={onPick} />
        ))}
      </ul>
    </section>
  );
}

function BannerResult({ item, busy, onPick }: { item: MangaBanner; busy: boolean; onPick: (image: string) => void }) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const small = size && !bannerFits(size.width, size.height);
  return (
    <li>
      <button
        type="button"
        disabled={busy || !size || small}
        onClick={() => onPick(item.image)}
        className="group block w-full overflow-hidden rounded-xl bg-canvas text-left disabled:cursor-not-allowed"
      >
        <img
          src={item.image}
          alt=""
          referrerPolicy="no-referrer"
          onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
          className={`aspect-[17/4] w-full object-cover ${small ? "opacity-40" : "group-hover:brightness-110"}`}
        />
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-sm">
          <span className="font-semibold">{item.title}</span>
          <span className="text-xs text-mute tabular-nums">
            {size && `${size.width} × ${size.height} px`}
            {small && ". Pequeno demais para o card"}
          </span>
        </span>
      </button>
      <a href={item.page} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 px-1 text-xs text-accent-text hover:underline">
        Ver no AniList <ExternalLink aria-hidden="true" size={12} />
      </a>
    </li>
  );
}
