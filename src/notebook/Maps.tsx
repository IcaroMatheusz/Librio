import { useState, type ReactNode } from "react";
import { FileImage, Images, Pencil, Trash2 } from "lucide-react";
import { newLibraryId } from "@shared/organization";
import { putMap, type BookMapImage } from "@shared/notebook";

import { ImagePicker } from "../components/shelf/ImagePicker";
import { saveArt, useArt } from "../shelf/art";
import { Button, Dialog, Field, IconButton } from "../ui/controls";
import { errorText } from "../ui/toastContext";
import { captureImage } from "./captures";
import type { NotebookAccess } from "./useNotebook";
import { ZoomImage } from "./ZoomImage";

/** De onde um mapa pode sair durante a leitura: a página à vista ou as imagens do livro. */
export interface MapSources {
  captures?: { label: string; from: string; load: () => Promise<Blob> }[];
  images?: readonly string[];
}

/** Nítido o bastante para ampliar nomes pequenos. */
const MAP_SIDE = 4096;

export function MapsPanel({
  access,
  sources,
  large,
  shown,
  onShow,
  action,
}: {
  access: NotebookAccess;
  sources?: MapSources;
  large?: boolean;
  /** Mapa aberto, quando quem chama precisa lembrar dele. */
  shown?: string;
  onShow?: (id: string) => void;
  action?: ReactNode;
}) {
  const { maps } = access.notebook;
  const [own, setOwn] = useState<string>();
  const selected = onShow ? shown : own;
  const setSelected = onShow ?? setOwn;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const [renaming, setRenaming] = useState<BookMapImage>();
  const current = maps.find(({ id }) => id === selected) ?? maps[0];
  const url = useArt(current?.image);

  async function add(title: string, from: string | undefined, load: () => Promise<Blob>) {
    setBusy(true);
    setError(undefined);
    try {
      const image = await saveArt(await load(), MAP_SIDE);
      const id = newLibraryId();
      if (await access.change((notebook) => putMap(notebook, { id, title, image, from }))) setSelected(id);
      setChoosing(false);
    } catch (failure) {
      setError(errorText(failure, "Não foi possível salvar este mapa."));
    } finally {
      setBusy(false);
    }
  }
  const numbered = `Mapa ${maps.length + 1}`;

  return (
    <div className={large ? "flex h-full flex-col gap-3" : "space-y-3"}>
      <div className="flex flex-wrap items-center gap-2">
        {sources?.captures?.map(({ label, from, load }) => (
          <Button key={label} icon={FileImage} disabled={busy} onClick={() => void add(from, from, load)}>{label}</Button>
        ))}
        {sources?.images && sources.images.length > 0 && (
          <Button icon={Images} disabled={busy} aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>Imagem do livro</Button>
        )}
        <ImagePicker label="Imagem do computador" busy={busy} onPick={(file) => void add(file.name.replace(/\.[^.]+$/, "") || numbered, undefined, async () => file)} />
        {action}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {choosing && sources?.images ? (
        <BookImages images={sources.images} busy={busy} onPick={(image) => void add(numbered, "Imagem do livro", () => captureImage(image))} />
      ) : current ? (
        <>
          {maps.length > 1 && (
            <div role="group" aria-label="Mapas" className="flex shrink-0 gap-2 overflow-x-auto pb-1">
              {maps.map((map) => (
                <MapThumb key={map.id} map={map} current={map.id === current.id} onSelect={() => setSelected(map.id)} />
              ))}
            </div>
          )}
          <div className={`overflow-hidden rounded-xl bg-canvas ${large ? "min-h-0 flex-1" : "h-[min(26rem,60dvh)]"}`}>
            {url && <ZoomImage key={current.id} url={url} alt={current.title} />}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {current.title}
              {current.from && current.from !== current.title && <span className="font-normal text-mute"> · {current.from}</span>}
            </p>
            <IconButton label="Renomear mapa" icon={Pencil} onClick={() => setRenaming(current)} />
            <IconButton label="Remover mapa" icon={Trash2} onClick={() => void access.remove("maps", current.id, `${current.title} foi removido.`)} />
          </div>
        </>
      ) : (
        <p className="max-w-prose text-sm leading-relaxed text-mute">
          {sources
            ? "Guarde aqui o mapa do mundo, uma árvore genealógica ou qualquer página que você queira consultar sem sair de onde está."
            : "Nenhum mapa ainda. Durante a leitura, o botão Mapas salvos guarda a página aberta ou uma imagem do livro."}
        </p>
      )}
      {renaming && (
        <RenameMap map={renaming} onClose={() => setRenaming(undefined)} onSave={(title) => access.change((notebook) => putMap(notebook, { ...renaming, title }))} />
      )}
    </div>
  );
}

function MapThumb({ map, current, onSelect }: { map: BookMapImage; current: boolean; onSelect: () => void }) {
  const url = useArt(map.image);
  return (
    <button
      type="button"
      aria-pressed={current}
      title={map.title}
      onClick={onSelect}
      className={`w-24 shrink-0 overflow-hidden rounded-lg border-2 bg-canvas ${current ? "border-accent" : "border-transparent hover:border-control"}`}
    >
      {url ? <img src={url} alt="" className="h-14 w-full object-cover" /> : <span className="block h-14" />}
      <span className="block truncate px-1.5 py-1 text-xs font-medium">{map.title}</span>
    </button>
  );
}

function BookImages({ images, busy, onPick }: { images: readonly string[]; busy: boolean; onPick: (image: string) => void }) {
  return (
    <ul aria-label="Imagens do livro" className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 overflow-y-auto">
      {images.map((image, index) => (
        <li key={image}>
          <button type="button" aria-label={`Usar a imagem ${index + 1}`} disabled={busy} onClick={() => onPick(image)} className="block w-full overflow-hidden rounded-lg border border-line bg-canvas hover:border-accent">
            <img src={image} alt="" loading="lazy" className="h-32 w-full object-contain" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function RenameMap({ map, onSave, onClose }: { map: BookMapImage; onSave: (title: string) => Promise<boolean>; onClose: () => void }) {
  const [title, setTitle] = useState(map.title);
  const save = () => void onSave(title).then((done) => done && onClose());
  return (
    <Dialog
      title="Nome do mapa"
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" disabled={!title.trim()} onClick={save}>Salvar</Button>
        </>
      }
    >
      <Field label="Nome" value={title} maxLength={80} autoFocus onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => event.key === "Enter" && title.trim() && save()} />
    </Dialog>
  );
}
