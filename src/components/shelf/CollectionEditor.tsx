import { useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowDownAZ, ArrowUp, BookSearch, GripVertical, Plus, Trash2, X } from "lucide-react";
import { bannerFrame } from "@shared/bannerFraming";
import { compareChapterTitles } from "@shared/chapterNavigation";
import { filterLibrary, defaultLibraryFilters } from "@shared/libraryEntries";
import { saveCollection, type Collection, type Editorial, type Member } from "@shared/organization";
import { compareIssues, seriesEvidence } from "@shared/seriesSuggestions";

import { saveArt } from "../../shelf/art";
import { useShelf } from "../../shelf/shelfContext";
import { Button, Dialog, Field, IconButton, Segmented, TextArea } from "../../ui/controls";
import { errorText, useToast } from "../../ui/toastContext";
import { Cover } from "../Cover";
import { BannerImage } from "./Banner";
import { BibliographyPicker } from "./BibliographyPicker";
import { ImagePicker } from "./ImagePicker";

type Section = "works" | "info" | "art";

export function CollectionEditor({ collection, isNew, onClose }: { collection: Collection; isNew: boolean; onClose: (saved?: Collection) => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [draft, setDraft] = useState(collection);
  const [section, setSection] = useState<Section>(isNew ? "works" : "info");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [dragged, setDragged] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const isSeries = draft.kind === "series";
  const kindName = isSeries ? "série" : "volume";

  const included = useMemo(
    () => new Set(draft.members.map(({ work }) => shelf.lookup.get(work)?.key ?? work)),
    [draft.members, shelf.lookup],
  );
  const available = useMemo(
    () => filterLibrary(shelf.entries, query, "all", { ...defaultLibraryFilters, sort: "title" }).filter(({ key }) => !included.has(key)),
    [included, query, shelf.entries],
  );
  const set = (field: keyof Editorial) => (event: { target: { value: string } }) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));
  const setMembers = (change: (members: Member[]) => Member[]) =>
    setDraft((current) => ({ ...current, members: change(current.members) }));

  function move(from: number, to: number) {
    setMembers((members) => {
      if (to < 0 || to >= members.length) return members;
      const next = [...members];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }

  function issueOf(key: string) {
    const entry = shelf.lookup.get(key);
    return (
      entry &&
      seriesEvidence({
        id: entry.key,
        title: entry.title,
        format: entry.format,
        filename: entry.local?.name,
        folder: entry.device?.folder,
        metadata: entry.local?.metadata,
      })?.issue
    );
  }

  function sort() {
    setMembers((members) =>
      [...members].sort((a, b) => {
        if (a.issue && b.issue) return compareIssues(a.issue, b.issue);
        return compareChapterTitles(shelf.lookup.get(a.work)?.title ?? "", shelf.lookup.get(b.work)?.title ?? "");
      }),
    );
  }

  async function pickArt(field: "cover" | "banner", file: File) {
    setError(undefined);
    try {
      const reference = await saveArt(file, field === "cover" ? 900 : 2200);
      setDraft((current) => ({
        ...current,
        [field]: reference,
        ...(field === "banner" ? { bannerFrame: bannerFrame() } : {}),
      }));
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title || draft.members.length === 0) {
      setError(!title ? `Informe um título para ${isSeries ? "a série" : "o volume"}.` : "Escolha pelo menos uma obra.");
      setSection(title ? "works" : "info");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const saved = { ...draft, title };
      await shelf.organize((data) => saveCollection(data, saved));
      notify({ text: isNew ? `${isSeries ? "Série criada" : "Volume criado"}.` : "Alterações salvas." });
      onClose(saved);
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
            setDraft((current) => ({ ...current, ...next, title: next.title || current.title }));
            setSearching(false);
          }}
        />
      </Dialog>
    );
  }

  const frame = bannerFrame(draft.bannerFrame);
  const setFrame = (change: Partial<typeof frame>) =>
    setDraft((current) => ({ ...current, bannerFrame: bannerFrame({ ...frame, ...change }) }));

  return (
    <Dialog
      wide
      title={isNew ? (isSeries ? "Nova série" : "Novo volume") : `Editar ${kindName}`}
      onClose={() => onClose()}
      footer={
        <>
          <Button variant="quiet" onClick={() => onClose()}>
            Cancelar
          </Button>
          <Button type="submit" form="collection-editor" variant="primary" busy={busy}>
            {isNew ? `Criar ${kindName}` : "Salvar"}
          </Button>
        </>
      }
    >
      <form id="collection-editor" onSubmit={(event) => void save(event)} className="space-y-5">
        <Field
          label="Título"
          value={draft.title}
          autoFocus={isNew}
          maxLength={200}
          placeholder={isSeries ? "Ex.: Vingadores" : "Ex.: Guerra Secreta"}
          onChange={set("title")}
        />
        <Segmented
          label="Parte do formulário"
          value={section}
          onChange={setSection}
          options={[
            { value: "works", label: `Obras (${draft.members.length})` },
            { value: "info", label: "Informações" },
            { value: "art", label: "Capa e banner" },
          ]}
        />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}

        {section === "works" && (
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Ordem de leitura</h3>
                {draft.members.length > 1 && (
                  <Button variant="quiet" icon={ArrowDownAZ} onClick={sort}>
                    Ordenar
                  </Button>
                )}
              </div>
              {draft.members.length === 0 && (
                <p className="py-6 text-sm text-mute">Escolha as obras ao lado, na ordem em que quer ler.</p>
              )}
              <ol className="max-h-80 overflow-y-auto">
                {draft.members.map((member, index) => {
                  const entry = shelf.lookup.get(member.work);
                  return (
                    <li
                      key={member.work}
                      draggable
                      onDragStart={() => setDragged(index)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragged !== undefined) move(dragged, index);
                        setDragged(undefined);
                      }}
                      className={`flex items-center gap-1.5 border-b border-line py-1.5 ${dragged === index ? "opacity-50" : ""}`}
                    >
                      <GripVertical aria-hidden="true" size={15} className="shrink-0 cursor-grab text-mute" />
                      <input
                        aria-label={`Número de ${entry?.title ?? "obra"}`}
                        value={member.issue ?? ""}
                        placeholder={String(index + 1)}
                        maxLength={12}
                        onChange={(event) =>
                          setMembers((members) =>
                            members.map((item, position) =>
                              position === index ? { ...item, issue: event.target.value || undefined } : item,
                            ),
                          )
                        }
                        className="h-8 w-11 shrink-0 rounded-md border border-line bg-canvas text-center text-xs font-semibold tabular-nums"
                      />
                      <span className="line-clamp-2 min-w-0 flex-1 text-sm">{entry?.title ?? "Obra indisponível"}</span>
                      <IconButton label="Mover para cima" icon={ArrowUp} disabled={index === 0} onClick={() => move(index, index - 1)} className="size-7" />
                      <IconButton
                        label="Mover para baixo"
                        icon={ArrowDown}
                        disabled={index === draft.members.length - 1}
                        onClick={() => move(index, index + 1)}
                        className="size-7"
                      />
                      <IconButton
                        label="Retirar"
                        icon={X}
                        onClick={() => setMembers((members) => members.filter((_, position) => position !== index))}
                        className="size-7"
                      />
                    </li>
                  );
                })}
              </ol>
            </div>
            <div>
              <input
                type="search"
                aria-label="Buscar obras para adicionar"
                placeholder="Buscar no acervo"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
                className="mb-2 h-9 w-full rounded-lg border border-control/60 bg-canvas px-3 text-sm placeholder:text-mute"
              />
              <ul className="max-h-80 overflow-y-auto">
                {available.slice(0, 200).map((entry) => (
                  <li key={entry.key}>
                    <button
                      type="button"
                      onClick={() => setMembers((members) => [...members, { work: entry.key, issue: isSeries ? issueOf(entry.key) : undefined }])}
                      className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left text-sm hover:bg-hover"
                    >
                      <Cover entry={entry} className="w-7 rounded-sm" />
                      <span className="line-clamp-2 min-w-0 flex-1">{entry.title}</span>
                      <Plus aria-hidden="true" size={16} className="shrink-0 text-mute" />
                    </button>
                  </li>
                ))}
              </ul>
              {available.length === 0 && <p className="py-6 text-sm text-mute">Nenhuma outra obra encontrada.</p>}
            </div>
          </div>
        )}

        {section === "info" && (
          <div className="space-y-4">
            <Button icon={BookSearch} onClick={() => setSearching(true)}>
              Buscar na Open Library
            </Button>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Autoria" value={draft.author ?? ""} maxLength={160} onChange={set("author")} />
              <Field label="Ilustração" value={draft.illustrator ?? ""} maxLength={160} onChange={set("illustrator")} />
              <Field label="Editora" value={draft.publisher ?? ""} maxLength={160} onChange={set("publisher")} />
              <Field label="Ano" value={draft.year ?? ""} inputMode="numeric" maxLength={4} onChange={set("year")} />
            </div>
            <TextArea
              label="Descrição"
              value={draft.description ?? ""}
              maxLength={4000}
              onChange={(description) => setDraft((current) => ({ ...current, description }))}
            />
          </div>
        )}

        {section === "art" && (
          <div className="space-y-6">
            <div className="flex items-end gap-4">
              <Cover title={draft.title} source={draft.cover || shelf.lookup.get(draft.members[0]?.work)?.cover} className="w-28" />
              <div className="flex flex-col items-start gap-2">
                <ImagePicker label="Escolher capa" onPick={(file) => void pickArt("cover", file)} />
                {draft.cover && (
                  <Button variant="quiet" icon={Trash2} onClick={() => setDraft((current) => ({ ...current, cover: undefined }))}>
                    Usar a capa da primeira obra
                  </Button>
                )}
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-bold">Banner</h3>
              <div className="aspect-[7/2] overflow-hidden rounded-xl bg-canvas">
                {draft.banner ? (
                  <BannerImage source={draft.banner} frame={frame} />
                ) : (
                  <p className="flex size-full items-center justify-center text-sm text-mute">Sem banner</p>
                )}
              </div>
              {draft.banner && (
                <div className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-3">
                  {(
                    [
                      ["x", "Horizontal", 0, 1],
                      ["y", "Vertical", 0, 1],
                      ["zoom", "Zoom", 1, 2.6],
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
                        onChange={(event) => setFrame({ [name]: Number(event.target.value) })}
                        className="mt-1 w-full accent-accent"
                      />
                    </label>
                  ))}
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <ImagePicker label="Escolher banner" onPick={(file) => void pickArt("banner", file)} />
                {draft.banner && (
                  <Button
                    variant="quiet"
                    icon={Trash2}
                    onClick={() => setDraft((current) => ({ ...current, banner: undefined, bannerFrame: undefined }))}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </form>
    </Dialog>
  );
}
