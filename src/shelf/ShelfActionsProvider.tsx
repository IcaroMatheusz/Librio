import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  BookOpen,
  CloudDownload,
  CloudOff,
  CloudUpload,
  EyeOff,
  FileSearch,
  FolderOpen,
  FolderPlus,
  HardDriveDownload,
  Image as ImageIcon,
  Info,
  Layers,
  Pencil,
  RotateCcw,
  Tag,
  Trash2,
  Ungroup,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { newLibraryId, removeCollection, saveCollection, type Collection } from "@shared/organization";
import { moveNotebook } from "@shared/notebook";
import { recordReading } from "@shared/readingHistory";
import { suggestSeries, type SeriesSuggestion } from "@shared/seriesSuggestions";

import type { LocalBook } from "../../shared/desktop";
import { BannerEditor } from "../components/shelf/BannerEditor";
import { BatchEditor } from "../components/shelf/BatchEditor";
import { CollectionEditor } from "../components/shelf/CollectionEditor";
import { SuggestionReview } from "../components/shelf/SuggestionReview";
import { WorkEditor } from "../components/shelf/WorkEditor";
import { deleteBook, getBookFile, removeOfflineCopy, uploadBook } from "../services/booksService";
import {
  addDroppedBooks,
  addLocalBooks,
  addLocalBooksFromDirectory,
  getLocalBookFile,
  isDesktopApp,
  relocateLocalBook,
  removeLocalBook,
  revealLocalBook,
} from "../services/localBooksService";
import { deleteVolume } from "../services/volumesService";
import { Button, Dialog, Field, Menu, ProgressBar, type MenuItem } from "../ui/controls";
import { type MenuAnchor } from "../ui/styles";
import { errorText, useToast } from "../ui/toastContext";
import { ShelfActionsContext, type ShelfActions } from "./actionsContext";
import { canRead, collectionPath, defaultContext, editionsIn, nextEdition, readPath, workPath } from "./reading";
import { useShelf } from "./shelfContext";
import {
  deviceProgressKey,
  forgetRemoteVolume,
  linkToCloud,
  progressKeyOf,
  saveLocalMetadata,
  type ShelfEntry,
} from "./shelfData";

const REMOTE_VOLUME = "remote-volume:";

interface Confirmation {
  title: string;
  text: string;
  action: string;
  run: () => Promise<void>;
}

type Open =
  | { kind: "work"; entry: ShelfEntry }
  | { kind: "banner"; entry: ShelfEntry }
  | { kind: "batch"; entries: ShelfEntry[] }
  | { kind: "collection"; collection: Collection; isNew: boolean }
  | { kind: "suggestions"; suggestions: SeriesSuggestion[]; added: ShelfEntry[] }
  | { kind: "volumes"; entries: ShelfEntry[] }
  | { kind: "category"; category: string }
  | { kind: "confirm"; confirmation: Confirmation }
  | { kind: "transfer"; title: string; percent: number | null };

export function ShelfActionsProvider({ children }: { children: ReactNode }) {
  const shelf = useShelf();
  const navigate = useNavigate();
  const notify = useToast();
  const [open, setOpen] = useState<Open>();
  const [menu, setMenu] = useState<{ label: string; anchor: MenuAnchor; items: MenuItem[] }>();
  const close = useCallback(() => setOpen(undefined), []);
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const { account, entries, reload, refresh, organize } = shelf;

  const actions = useMemo<ShelfActions>(() => {
    const attempt = async (work: () => Promise<void>) => {
      try {
        await work();
      } catch (error) {
        notify({ text: errorText(error), tone: "error" });
      }
    };
    const confirm = (confirmation: Confirmation) => setOpen({ kind: "confirm", confirmation });

    const candidates = (items: ShelfEntry[]) =>
      items.map((entry) => ({
        id: entry.key,
        title: entry.title,
        format: entry.format,
        filename: entry.local?.name,
        folder: entry.device?.folder,
        metadata: entry.local?.metadata,
      }));

    async function add(pick: () => Promise<LocalBook[]>) {
      await attempt(async () => {
        const books = await pick();
        if (books.length === 0) return;
        await reload();
        const added = books.map((book): ShelfEntry => ({
          key: `device:${book.id}`,
          title: book.title,
          format: book.file_type,
          category: book.folder,
          offline: true,
          linked: false,
          checkpoint: { percent: 0 },
          editorial: {},
          device: book,
          local: {
            uri: `device:${book.id}`,
            name: `${book.title}.${book.file_type}`,
            size: book.file_size,
            format: book.file_type,
          },
        }));
        const suggestions = suggestSeries(
          candidates([...entries, ...added]),
          shelf.organization.groups,
          new Set(added.map(({ key }) => key)),
        );
        setOpen({ kind: "suggestions", suggestions, added });
      });
    }

    /** Leva edições, coleções e posição para a cópia da nuvem antes de soltar a local. */
    async function dropDevice(entry: ShelfEntry) {
      if (!entry.device) return;
      const cloudKey = entry.cloud && `cloud:${entry.cloud.id}`;
      if (cloudKey) {
        await recordReading(progressKeyOf({ cloud: entry.cloud }), entry.checkpoint);
        await moveNotebook(account, entry.key, cloudKey);
        await organize((data) => {
          if (data.edits[entry.key]) data.edits[cloudKey] = data.edits[entry.key];
          for (const group of data.groups) {
            group.members = group.members.map((member) =>
              member.work === entry.key ? { ...member, work: cloudKey } : member,
            );
          }
        });
      }
      await removeLocalBook(entry.device.id);
      await saveLocalMetadata(entry.device.id, undefined);
    }

    async function upload(entry: ShelfEntry) {
      if (!entry.device || !account) return;
      const title = `Enviando ${entry.title}`;
      setOpen({ kind: "transfer", title, percent: 0 });
      try {
        const blob = await getLocalBookFile(entry.device.id);
        const cover = entry.device.cover_url
          ? await fetch(entry.device.cover_url).then((response) => (response.ok ? response.blob() : undefined))
          : undefined;
        const book = await uploadBook(
          account,
          new File([blob], `${entry.device.title}.${entry.device.file_type}`),
          entry.title,
          entry.detail ?? "",
          (percent) => setOpen({ kind: "transfer", title, percent }),
          cover,
        );
        await linkToCloud(account, entry.device.id, book.id);
        await refresh();
        notify({ text: "Obra disponível também no celular e no site." });
      } finally {
        setOpen(undefined);
      }
    }

    async function keepOffline(entry: ShelfEntry) {
      if (!entry.cloud) return;
      const title = `Baixando ${entry.title}`;
      setOpen({ kind: "transfer", title, percent: 0 });
      try {
        await getBookFile(entry.cloud.file_path, entry.cloud.file_size, ({ percent }) =>
          setOpen({ kind: "transfer", title, percent }),
        );
        await reload();
        notify({ text: "Pronta para ler sem internet." });
      } finally {
        setOpen(undefined);
      }
    }

    function openWorkMenu(entry: ShelfEntry, anchor: MenuAnchor) {
      const context = defaultContext(shelf, entry);
      const { device, cloud } = entry;
      const started = entry.checkpoint.percent > 0 && entry.checkpoint.percent < 100;
      const inVolume = shelf.index.memberVolumes.has(entry.key);
      const items: MenuItem[] = [
        {
          label: started ? "Continuar lendo" : "Ler",
          icon: BookOpen,
          disabled: !canRead(entry),
          onSelect: () => navigate(readPath(entry, context)),
        },
      ];
      if (entry.checkpoint.percent > 0) {
        items.push({
          label: "Ler do início",
          icon: RotateCcw,
          disabled: !canRead(entry),
          onSelect: () => navigate(readPath(entry, context, "start")),
        });
      }
      items.push(
        { label: "Ver detalhes", icon: Info, onSelect: () => navigate(workPath(entry.key)) },
        { label: "Editar obra", icon: Pencil, separated: true, onSelect: () => setOpen({ kind: "work", entry }) },
        {
          label: entry.editorial.banner ? "Trocar ou remover banner" : "Escolher banner",
          icon: ImageIcon,
          onSelect: () => setOpen({ kind: "banner", entry }),
        },
        {
          label: inVolume ? "Adicionar a outro volume" : "Adicionar a um volume",
          icon: Layers,
          onSelect: () => actions.addToVolume([entry]),
        },
      );
      if (started && !entry.checkpoint.hidden) {
        items.push({
          label: "Tirar de Continuar lendo",
          icon: EyeOff,
          onSelect: () =>
            void attempt(async () => {
              await recordReading(progressKeyOf(entry), { ...entry.checkpoint, hidden: true });
              await reload();
            }),
        });
      }
      if (device && !device.available) {
        items.push({
          label: "Localizar arquivo",
          icon: FileSearch,
          separated: true,
          onSelect: () =>
            void attempt(async () => {
              if (!(await relocateLocalBook(device.id))) return;
              await reload();
              notify({ text: "Arquivo reconectado. Sua posição foi mantida." });
            }),
        });
      }
      if (device?.available) {
        items.push({
          label: "Mostrar na pasta",
          icon: FolderOpen,
          separated: true,
          onSelect: () => void attempt(() => revealLocalBook(device.id)),
        });
        if (account && !cloud) {
          items.push({ label: "Enviar para a nuvem", icon: CloudUpload, onSelect: () => void attempt(() => upload(entry)) });
        }
      }
      if (cloud && !device) {
        items.push(
          entry.offline
            ? {
                label: "Remover cópia deste computador",
                icon: CloudOff,
                separated: true,
                onSelect: () =>
                  void attempt(async () => {
                    await removeOfflineCopy(cloud);
                    await reload();
                    notify({ text: "Cópia removida. A obra continua na nuvem." });
                  }),
              }
            : {
                label: "Disponibilizar sem internet",
                icon: CloudDownload,
                separated: true,
                onSelect: () => void attempt(() => keepOffline(entry)),
              },
        );
      }
      if (device) {
        items.push({
          label: "Remover do acervo",
          icon: Trash2,
          danger: true,
          separated: true,
          onSelect: () =>
            confirm({
              title: "Remover do acervo?",
              text: cloud
                ? `“${entry.title}” sai deste computador e continua na nuvem. O arquivo original não é apagado.`
                : `“${entry.title}” sai da estante. O arquivo original continua na pasta em que está.`,
              action: "Remover",
              run: async () => {
                await dropDevice(entry);
                await reload();
              },
            }),
        });
      }
      if (cloud) {
        items.push({
          label: "Excluir da nuvem",
          icon: Trash2,
          danger: true,
          separated: !device,
          onSelect: () =>
            confirm({
              title: "Excluir da nuvem?",
              text: `O arquivo enviado de “${entry.title}” será apagado da sua conta e deixará de aparecer no celular. ${
                device ? "O arquivo deste computador é mantido." : "Não é possível desfazer."
              }`,
              action: "Excluir",
              run: async () => {
                if (device) await recordReading(deviceProgressKey(device.id), entry.checkpoint);
                const warning = await deleteBook(cloud);
                await refresh();
                if (warning) notify({ text: warning, tone: "error" });
              },
            }),
        });
      }
      setMenu({ label: `Ações de ${entry.title}`, anchor, items });
    }

    function openCollectionMenu(collection: Collection, anchor: MenuAnchor) {
      const isSeries = collection.kind === "series";
      const remoteId = collection.id.startsWith(REMOTE_VOLUME) ? collection.id.slice(REMOTE_VOLUME.length) : undefined;
      const editions = editionsIn(shelf, { kind: collection.kind, id: collection.id });
      const next = nextEdition(editions);
      setMenu({
        label: `Ações de ${collection.title}`,
        anchor,
        items: [
          {
            label: "Continuar leitura",
            icon: BookOpen,
            disabled: !next || !canRead(next),
            onSelect: () => next && navigate(readPath(next, { kind: collection.kind, id: collection.id })),
          },
          { label: "Ver detalhes", icon: Info, onSelect: () => navigate(collectionPath(collection.kind, collection.id)) },
          {
            label: "Editar e organizar",
            icon: Pencil,
            separated: true,
            onSelect: () => setOpen({ kind: "collection", collection, isNew: false }),
          },
          ...(isSeries
            ? [
                {
                  label: "Criar volume com estas obras",
                  icon: FolderPlus,
                  onSelect: () =>
                    setOpen({
                      kind: "collection",
                      isNew: true,
                      collection: { ...collection, id: newLibraryId(), kind: "volume", signature: undefined, createdAt: undefined },
                    }),
                },
              ]
            : []),
          {
            label: isSeries ? "Desagrupar série" : "Excluir volume",
            icon: isSeries ? Ungroup : Trash2,
            danger: true,
            separated: true,
            onSelect: () =>
              confirm({
                title: isSeries ? "Desagrupar a série?" : "Excluir o volume?",
                text: `Só o agrupamento “${collection.title}” é desfeito. Todas as obras, posições e arquivos são preservados.`,
                action: isSeries ? "Desagrupar" : "Excluir volume",
                run: async () => {
                  if (remoteId && account && shelf.volumes.some(({ id }) => id === remoteId)) {
                    await deleteVolume(account, remoteId);
                    await forgetRemoteVolume(account, remoteId);
                  }
                  await organize((data) => removeCollection(data, collection.id, collection.kind));
                  navigate("/library", { replace: true });
                },
              }),
          },
        ],
      });
    }

    const createCollection = (kind: Collection["kind"], works: ShelfEntry[] = []) =>
      setOpen({
        kind: "collection",
        isNew: true,
        collection: { id: newLibraryId(), kind, title: "", members: works.map(({ key }) => ({ work: key })) },
      });

    const actions: ShelfActions = {
      addFiles: () => add(addLocalBooks),
      addFolder: () => add(addLocalBooksFromDirectory),
      addDropped: (files) => (isDesktopApp() ? add(() => addDroppedBooks(files)) : Promise.resolve()),
      detectSeries: () => {
        const suggestions = suggestSeries(candidates(entries), shelf.organization.groups);
        if (suggestions.length) setOpen({ kind: "suggestions", suggestions, added: [] });
        else notify({ text: "Nenhuma nova série encontrada. Você pode criar uma manualmente." });
      },
      createCollection,
      editCollection: (collection) => setOpen({ kind: "collection", collection, isNew: false }),
      editWork: (entry) => setOpen({ kind: "work", entry }),
      editBanner: (entry) => setOpen({ kind: "banner", entry }),
      editMany: (items) => setOpen({ kind: "batch", entries: items }),
      addToVolume: (items) =>
        shelf.volumeCollections.length ? setOpen({ kind: "volumes", entries: items }) : createCollection("volume", items),
      renameCategory: (category) => setOpen({ kind: "category", category }),
      openWorkMenu,
      openCollectionMenu,
    };
    return actions;
  }, [account, entries, navigate, notify, organize, refresh, reload, shelf]);

  return (
    <ShelfActionsContext.Provider value={actions}>
      {children}
      {menu && <Menu {...menu} onClose={closeMenu} />}
      {open?.kind === "work" && <WorkEditor entry={open.entry} onClose={close} />}
      {open?.kind === "banner" && <BannerEditor entry={open.entry} onClose={close} />}
      {open?.kind === "batch" && <BatchEditor entries={open.entries} onClose={close} />}
      {open?.kind === "collection" && (
        <CollectionEditor
          key={open.collection.id}
          collection={open.collection}
          isNew={open.isNew}
          onClose={(saved) => {
            close();
            if (saved && open.isNew) navigate(collectionPath(saved.kind, saved.id));
          }}
        />
      )}
      {open?.kind === "suggestions" && <SuggestionReview suggestions={open.suggestions} added={open.added} onClose={close} />}
      {open?.kind === "volumes" && (
        <VolumeChoice entries={open.entries} onClose={close} onCreate={() => actions.createCollection("volume", open.entries)} />
      )}
      {open?.kind === "category" && <CategoryDialog category={open.category} onClose={close} />}
      {open?.kind === "confirm" && <ConfirmDialog confirmation={open.confirmation} onClose={close} />}
      {open?.kind === "transfer" && (
        <div role="status" className="enter fixed right-5 bottom-5 z-50 w-80 rounded-xl border border-line bg-raised p-4 text-sm shadow-lg shadow-black/25">
          <p className="mb-2 flex items-center gap-2 font-medium">
            <HardDriveDownload aria-hidden="true" size={16} className="shrink-0 text-accent-text" />
            <span className="truncate">{open.title}</span>
            <span className="ml-auto tabular-nums">{open.percent ?? 0}%</span>
          </p>
          <ProgressBar value={open.percent ?? 0} label={open.title} />
        </div>
      )}
    </ShelfActionsContext.Provider>
  );
}

function ConfirmDialog({ confirmation, onClose }: { confirmation: Confirmation; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog
      title={confirmation.title}
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            busy={busy}
            onClick={() => {
              setBusy(true);
              confirmation.run().then(onClose, (failure: unknown) => {
                setError(errorText(failure));
                setBusy(false);
              });
            }}
          >
            {confirmation.action}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-soft">{confirmation.text}</p>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}

function VolumeChoice({ entries, onClose, onCreate }: { entries: ShelfEntry[]; onClose: () => void; onCreate: () => void }) {
  const shelf = useShelf();
  const notify = useToast();
  const [error, setError] = useState<string>();

  async function choose(volume: Collection) {
    try {
      const present = new Set(volume.members.map(({ work }) => shelf.lookup.get(work)?.key ?? work));
      const added = entries.filter(({ key }) => !present.has(key)).map(({ key }) => ({ work: key }));
      await shelf.organize((data) => saveCollection(data, { ...volume, members: [...volume.members, ...added] }));
      notify({ text: added.length ? `Adicionado a ${volume.title}.` : `Já estava em ${volume.title}.` });
      onClose();
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  return (
    <Dialog
      title="Adicionar a um volume"
      onClose={onClose}
      footer={
        <Button icon={FolderPlus} onClick={onCreate}>
          Novo volume
        </Button>
      }
    >
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <ul className="-mx-2">
        {shelf.volumeCollections.map((volume) => (
          <li key={volume.id}>
            <button
              type="button"
              onClick={() => void choose(volume)}
              className="flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-hover"
            >
              <span className="truncate">{volume.title}</span>
              <span className="shrink-0 text-mute tabular-nums">{volume.members.length}</span>
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function CategoryDialog({ category, onClose }: { category: string; onClose: () => void }) {
  const shelf = useShelf();
  const [name, setName] = useState(category);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const works = shelf.entries.filter((entry) => entry.category === category);
  const local = works.filter(({ device }) => device);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
      onClose();
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={removing ? "Remover obras da categoria?" : "Gerenciar categoria"}
      onClose={onClose}
      footer={
        removing ? (
          <>
            <Button variant="quiet" onClick={() => setRemoving(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              busy={busy}
              onClick={() =>
                void run(async () => {
                  for (const { device } of local) if (device) await removeLocalBook(device.id);
                  await shelf.reload();
                })
              }
            >
              Remover {local.length}
            </Button>
          </>
        ) : (
          <>
            {local.length > 0 && (
              <Button variant="danger" icon={Trash2} onClick={() => setRemoving(true)} className="mr-auto">
                Remover obras
              </Button>
            )}
            <Button variant="quiet" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              icon={Tag}
              busy={busy}
              disabled={!name.trim() || name.trim() === category}
              onClick={() =>
                void run(() =>
                  shelf.organize((data) => {
                    for (const { key } of works) data.edits[key] = { ...data.edits[key], category: name.trim() };
                  }),
                )
              }
            >
              Renomear
            </Button>
          </>
        )
      }
    >
      {removing ? (
        <p className="text-sm leading-relaxed text-soft">
          {local.length} {local.length === 1 ? "obra sai" : "obras saem"} da estante. Os arquivos originais continuam na pasta em que estão.
        </p>
      ) : (
        <Field label="Nome da categoria" value={name} maxLength={100} autoFocus onChange={(event) => setName(event.target.value)} hint={`${works.length} ${works.length === 1 ? "obra" : "obras"}`} />
      )}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </Dialog>
  );
}
