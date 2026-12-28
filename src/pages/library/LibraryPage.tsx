import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  CloudUpload,
  FilePlus2,
  FolderInput,
  FolderPlus,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  defaultLibraryFilters,
  type LibraryFilters,
  type ReadingFilter,
} from "@shared/libraryEntries";
import { shelfTiles } from "@shared/shelfGrouping";
import { supportedFormats } from "@shared/types";
import { featuredVolumeLimit, findVolumes } from "@shared/volumeShelf";

import { ContinueReading } from "../../components/shelf/ContinueReading";
import { ShelfTile } from "../../components/shelf/ShelfTile";
import { VolumeTile } from "../../components/shelf/VolumeTile";
import { useAuth } from "../../contexts/useAuth";
import { isDesktopApp } from "../../services/localBooksService";
import { useShelfActions } from "../../shelf/actionsContext";
import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, EmptyState, IconButton, Menu, Notice, Segmented, Select, Switch } from "../../ui/controls";
import { anchorBelow, buttonClass, type MenuAnchor } from "../../ui/styles";

// Só o site tem o banner; o app instalado nem leva esse arquivo.
const Welcome = import.meta.env.VITE_ELECTRON_BUILD ? undefined : lazy(() => import("../../components/site/Welcome"));

type Density = "comfortable" | "auto" | "compact";
const densities: Record<Density, string> = { comfortable: "188px", auto: "148px", compact: "112px" };
const DENSITY_KEY = "librio:shelf-density:v1";
const GROUPED_KEY = "librio:shelf-grouped:v1";

export default function LibraryPage() {
  const shelf = useShelf();
  const actions = useShelfActions();
  const { isOffline } = useAuth();
  const navigate = useNavigate();
  const desktop = isDesktopApp();
  const [query, setQuery] = useState("");
  const [reading, setReading] = useState<ReadingFilter>("all");
  const [filters, setFilters] = useState<LibraryFilters>(defaultLibraryFilters);
  const [grouped, setGrouped] = useState(() => localStorage.getItem(GROUPED_KEY) !== "false");
  const [density, setDensity] = useState<Density>(() => {
    const saved = localStorage.getItem(DENSITY_KEY);
    return saved === "comfortable" || saved === "compact" ? saved : "auto";
  });
  const [showFilters, setShowFilters] = useState(false);
  const [selection, setSelection] = useState<ReadonlySet<string>>();
  const [addMenu, setAddMenu] = useState<MenuAnchor>();
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (document.querySelector("dialog[open]")) return;
      const typing = event.target instanceof HTMLElement && event.target.closest("input, textarea, select");
      if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") || (event.key === "/" && !typing)) {
        event.preventDefault();
        search.current?.focus();
        search.current?.select();
      } else if (event.key === "Escape" && !typing) setSelection(undefined);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const change = (next: Partial<LibraryFilters>) => setFilters((current) => ({ ...current, ...next }));
  const activeFilters = (
    ["location", "format", "offline", "category", "grouping", "showVolumeWorks"] as const
  ).filter((name) => filters[name] !== defaultLibraryFilters[name]).length;
  const narrowed = Boolean(query.trim()) || reading !== "all" || activeFilters > 0;
  const selecting = Boolean(selection);

  const { entries, index } = shelf;
  const tiles = useMemo(
    () => shelfTiles(entries, index, query, reading, filters, grouped && !selecting),
    [entries, filters, grouped, index, query, reading, selecting],
  );
  const volumes = useMemo(() => {
    const cards = findVolumes(shelf.volumeCards, query, query.trim() ? "name" : "recent");
    return query.trim() ? cards : cards.slice(0, featuredVolumeLimit);
  }, [query, shelf.volumeCards]);
  const selected = useMemo(() => entries.filter(({ key }) => selection?.has(key)), [entries, selection]);

  function toggle(entry: ShelfEntry) {
    const next = new Set(selection);
    if (!next.delete(entry.key)) next.add(entry.key);
    setSelection(next);
  }
  function clearAll() {
    setQuery("");
    setReading("all");
    setFilters({ ...defaultLibraryFilters, sort: filters.sort });
  }

  const addItems = [
    ...(desktop
      ? [
          { label: "Arquivos deste computador", icon: FilePlus2, onSelect: () => void actions.addFiles() },
          { label: "Pasta inteira", icon: FolderInput, onSelect: () => void actions.addFolder() },
        ]
      : []),
    ...(shelf.account && !isOffline
      ? [{ label: "Enviar para a nuvem", icon: CloudUpload, onSelect: () => navigate("/upload") }]
      : []),
    { label: "Nova série", icon: FolderPlus, separated: true, onSelect: () => actions.createCollection("series") },
    { label: "Novo volume", icon: Layers, onSelect: () => actions.createCollection("volume") },
    { label: "Detectar séries", icon: Sparkles, onSelect: actions.detectSeries },
  ];

  const isEmpty = shelf.ready && !shelf.refreshing && entries.length === 0;

  return (
    <div className="mx-auto max-w-[1680px] px-4 pt-5 pb-24 sm:px-7">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="mr-auto text-2xl font-extrabold tracking-tight">
          Minha estante
          {entries.length > 0 && (
            <span className="ml-3 text-sm font-medium tracking-normal text-mute tabular-nums">
              {entries.length} {entries.length === 1 ? "obra" : "obras"}
            </span>
          )}
        </h1>
        <label className="relative w-full sm:w-72 lg:w-96">
          <span className="sr-only">Buscar no acervo</span>
          <Search aria-hidden="true" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              setQuery("");
              event.currentTarget.blur();
            }}
            placeholder="Título, autoria, série ou número"
            className="h-9.5 w-full rounded-lg border border-control/60 bg-surface pr-3 pl-9 text-sm placeholder:text-mute hover:border-control"
          />
        </label>
        <Button
          variant="primary"
          icon={Plus}
          aria-haspopup="menu"
          onClick={(event) => setAddMenu(anchorBelow(event.currentTarget))}
        >
          Adicionar
        </Button>
        {addMenu && <Menu label="Adicionar ao acervo" anchor={addMenu} items={addItems} onClose={() => setAddMenu(undefined)} />}
      </header>

      {(shelf.failed || shelf.cloudError) && (
        <div className="mt-4">
          <Notice
            tone={shelf.failed ? "error" : "info"}
            action={
              <button type="button" onClick={() => void shelf.refresh()} className="font-semibold underline underline-offset-2">
                Tentar novamente
              </button>
            }
          >
            {shelf.failed ?? shelf.cloudError}
          </Notice>
        </div>
      )}

      {!shelf.ready || (shelf.refreshing && entries.length === 0) ? (
        <LibrarySkeleton />
      ) : isEmpty ? (
        <EmptyState
          wizard="reading"
          title="A estante está esperando a primeira obra"
          actions={
            <>
              {desktop && (
                <>
                  <Button variant="primary" icon={FilePlus2} onClick={() => void actions.addFiles()}>
                    Escolher arquivos
                  </Button>
                  <Button icon={FolderInput} onClick={() => void actions.addFolder()}>
                    Escolher pasta
                  </Button>
                </>
              )}
              {!desktop && shelf.account && (
                <Link to="/upload" className={buttonClass("primary")}>
                  <CloudUpload aria-hidden="true" size={16} />
                  Enviar uma obra
                </Link>
              )}
            </>
          }
        >
          {desktop
            ? "Arraste quadrinhos, mangás e livros para esta janela. Os arquivos continuam na pasta em que estão."
            : "Envie um PDF, EPUB, CBR ou CBZ para ler aqui, no computador e no celular."}
        </EmptyState>
      ) : (
        <>
          {Welcome && !desktop && !narrowed && !selecting && (
            <Suspense fallback={<div className="mt-13 mb-5 h-52 rounded-2xl bg-surface" />}>
              <Welcome />
            </Suspense>
          )}
          {!narrowed && !selecting && <ContinueReading />}

          {volumes.length > 0 && !selecting && reading === "all" && activeFilters === 0 && (
            <section aria-labelledby="volumes-title" className="mt-9">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 id="volumes-title" className="text-lg font-bold">
                  Volumes
                </h2>
                <Link to="/volumes" className="rounded-md text-sm font-semibold text-accent-text hover:underline">
                  Ver todos ({shelf.volumeCards.length})
                </Link>
              </div>
              <div className="shelf-rail -mx-1 flex snap-x gap-3 overflow-x-auto px-1 py-1">
                {volumes.map((card) => (
                  <div key={card.collection.id} className="w-72 shrink-0 snap-start">
                    <VolumeTile card={card} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="works-title" className="mt-9">
            <div className="sticky top-0 z-10 -mx-2 flex flex-wrap items-center gap-2 bg-canvas px-2 py-2.5">
              <h2 id="works-title" className="mr-3 text-lg font-bold">
                {narrowed ? `${tiles.length} ${tiles.length === 1 ? "resultado" : "resultados"}` : "Obras"}
              </h2>
              <Segmented
                label="Situação da leitura"
                value={reading}
                onChange={setReading}
                options={[
                  { value: "all", label: "Todas" },
                  { value: "reading", label: "Lendo" },
                  { value: "unstarted", label: "Não iniciadas" },
                  { value: "completed", label: "Concluídas" },
                ]}
              />
              <div className="ml-auto flex items-center gap-2">
                <Select
                  label="Ordenar por"
                  hideLabel
                  value={filters.sort}
                  onChange={(event) => change({ sort: event.target.value as LibraryFilters["sort"] })}
                  className="w-42"
                >
                  <option value="default">Por categoria</option>
                  <option value="title">Por título</option>
                  <option value="recent">Leitura recente</option>
                  <option value="progress">Por progresso</option>
                </Select>
                <Button
                  icon={SlidersHorizontal}
                  aria-expanded={showFilters}
                  onClick={() => setShowFilters(!showFilters)}
                  className={activeFilters ? "border-accent! text-accent-text!" : ""}
                >
                  Filtros{activeFilters > 0 && ` (${activeFilters})`}
                </Button>
                <IconButton
                  label="Selecionar várias obras"
                  icon={ListChecks}
                  pressed={selecting}
                  onClick={() => setSelection(selecting ? undefined : new Set())}
                />
              </div>
            </div>

            {showFilters && (
              <div className="enter mb-5 grid items-end gap-x-5 gap-y-3 rounded-xl bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Select label="Onde está" value={filters.location} onChange={(event) => change({ location: event.target.value as LibraryFilters["location"] })}>
                  <option value="all">Em qualquer lugar</option>
                  <option value="local">Neste computador</option>
                  <option value="cloud">Na nuvem</option>
                  <option value="both">Nos dois</option>
                </Select>
                <Select label="Formato" value={filters.format} onChange={(event) => change({ format: event.target.value as LibraryFilters["format"] })}>
                  <option value="all">Todos</option>
                  {supportedFormats.map((format) => (
                    <option key={format} value={format}>
                      {format.toUpperCase()}
                    </option>
                  ))}
                </Select>
                <div className="flex items-end gap-1">
                  <Select label="Categoria" value={filters.category} onChange={(event) => change({ category: event.target.value })} className="min-w-0 flex-1">
                    <option value="">Todas</option>
                    {shelf.categories.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </Select>
                  {filters.category && (
                    <IconButton label="Gerenciar categoria" icon={Tag} onClick={() => actions.renameCategory(filters.category)} />
                  )}
                </div>
                <Select label="Agrupamento" value={filters.grouping} onChange={(event) => change({ grouping: event.target.value as LibraryFilters["grouping"] })}>
                  <option value="all">Séries e avulsas</option>
                  <option value="series">Só séries</option>
                  <option value="individual">Só avulsas</option>
                </Select>
                <Switch
                  label="Agrupar séries"
                  checked={grouped}
                  onChange={(value) => {
                    setGrouped(value);
                    localStorage.setItem(GROUPED_KEY, String(value));
                  }}
                />
                <Switch label="Mostrar obras de volumes" checked={filters.showVolumeWorks} onChange={(showVolumeWorks) => change({ showVolumeWorks })} />
                <Switch label="Só as que abrem sem internet" checked={filters.offline} onChange={(offline) => change({ offline })} />
                <Segmented
                  label="Tamanho das capas"
                  value={density}
                  onChange={(value) => {
                    setDensity(value);
                    localStorage.setItem(DENSITY_KEY, value);
                  }}
                  options={[
                    { value: "compact", label: "Pequenas" },
                    { value: "auto", label: "Médias" },
                    { value: "comfortable", label: "Grandes" },
                  ]}
                />
              </div>
            )}

            {tiles.length === 0 ? (
              <EmptyState
                wizard={narrowed ? "confused" : "winking"}
                title={narrowed ? "Nada por aqui com estes critérios" : "Suas obras estão nos volumes"}
                actions={
                  narrowed ? (
                    <Button onClick={clearAll}>Limpar busca e filtros</Button>
                  ) : (
                    <Button onClick={() => change({ showVolumeWorks: true })}>Mostrar aqui também</Button>
                  )
                }
              >
                {narrowed
                  ? "Tente outro termo ou remova algum filtro."
                  : "Para não repetir, a estante mostra só o que ainda não está em um volume."}
              </EmptyState>
            ) : (
              <div
                className="mt-2 grid gap-x-5 gap-y-6"
                style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${densities[density]}, 28vw), 1fr))` }}
              >
                {tiles.map(({ entry, group }) => (
                  <ShelfTile
                    key={`${group ? "group" : "work"}:${entry.key}`}
                    entry={entry as ShelfEntry}
                    group={group}
                    selecting={selecting}
                    selected={selection?.has(entry.key)}
                    onSelect={() => toggle(entry as ShelfEntry)}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {selection && (
        <div
          role="toolbar"
          aria-label="Ações para as obras selecionadas"
          className="enter fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-xl border border-line bg-raised p-2 shadow-lg shadow-black/25"
        >
          <span className="px-2.5 text-sm font-semibold tabular-nums">
            {selected.length} {selected.length === 1 ? "selecionada" : "selecionadas"}
          </span>
          <Button variant="quiet" onClick={() => setSelection(new Set(tiles.map(({ entry }) => entry.key)))}>
            Todas
          </Button>
          <Button variant="quiet" icon={Pencil} disabled={!selected.length} onClick={() => actions.editMany(selected)}>
            Editar
          </Button>
          <Button variant="quiet" icon={FolderPlus} disabled={!selected.length} onClick={() => actions.createCollection("series", selected)}>
            Criar série
          </Button>
          <Button variant="quiet" icon={Layers} disabled={!selected.length} onClick={() => actions.addToVolume(selected)}>
            Pôr em volume
          </Button>
          <IconButton label="Encerrar seleção" hint="Esc" icon={X} onClick={() => setSelection(undefined)} />
        </div>
      )}
    </div>
  );
}

function LibrarySkeleton() {
  return (
    <div role="status" aria-label="Carregando o acervo" className="mt-8">
      <div className="skeleton h-52 rounded-2xl" />
      <div className="mt-10 grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-5">
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index}>
            <div className="skeleton aspect-2/3 rounded-md" style={{ animationDelay: `${(index % 6) * 90}ms` }} />
            <div className="skeleton mt-2.5 h-3 w-3/4 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
