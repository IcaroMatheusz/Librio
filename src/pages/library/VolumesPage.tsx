import { useMemo, useState } from "react";
import { LayoutGrid, List, Plus, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { findVolumes, volumeSortOptions, type VolumeSort } from "@shared/volumeShelf";

import { Cover } from "../../components/Cover";
import { VolumeTile } from "../../components/shelf/VolumeTile";
import { useShelfActions } from "../../shelf/actionsContext";
import { collectionPath } from "../../shelf/reading";
import { useShelf } from "../../shelf/shelfContext";
import { Button, EmptyState, ProgressBar, Segmented, Select } from "../../ui/controls";

const VIEW_KEY = "librio:volumes-view:v1";

export default function VolumesPage() {
  const shelf = useShelf();
  const actions = useShelfActions();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<VolumeSort>("recent");
  const [view, setView] = useState<"covers" | "list">(() => (localStorage.getItem(VIEW_KEY) === "list" ? "list" : "covers"));
  const cards = useMemo(() => findVolumes(shelf.volumeCards, query, sort), [query, shelf.volumeCards, sort]);
  const total = shelf.volumeCards.length;

  return (
    <div className="mx-auto max-w-[1680px] px-4 pt-5 pb-16 sm:px-7">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-extrabold tracking-tight">
          Volumes
          {total > 0 && <span className="ml-3 text-sm font-medium tracking-normal text-mute tabular-nums">{total}</span>}
        </h1>
        <Button variant="primary" icon={Plus} onClick={() => actions.createCollection("volume")}>
          Novo volume
        </Button>
      </header>
      {total === 0 ? (
        shelf.ready && (
          <EmptyState
            wizard="winking"
            title="Junte capítulos em um volume"
            actions={
              <Button variant="primary" icon={Plus} onClick={() => actions.createCollection("volume")}>
                Criar o primeiro volume
              </Button>
            }
          >
            Um volume reúne edições na ordem em que você quer ler. Ao terminar uma, o leitor já oferece a seguinte.
          </EmptyState>
        )
      ) : (
        <>
          <div className="mt-5 mb-5 flex flex-wrap items-center gap-2">
            <label className="relative w-full sm:w-80">
              <span className="sr-only">Buscar volume</span>
              <Search aria-hidden="true" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mute" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar volume"
                className="h-9.5 w-full rounded-lg border border-control/60 bg-surface pr-3 pl-9 text-sm placeholder:text-mute hover:border-control"
              />
            </label>
            <Select label="Ordenar por" hideLabel value={sort} onChange={(event) => setSort(event.target.value as VolumeSort)} className="w-44">
              {volumeSortOptions.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Segmented
              label="Exibição"
              className="ml-auto"
              value={view}
              onChange={(value) => {
                setView(value);
                localStorage.setItem(VIEW_KEY, value);
              }}
              options={[
                { value: "covers", label: "Capas", icon: LayoutGrid },
                { value: "list", label: "Lista", icon: List },
              ]}
            />
          </div>
          {cards.length === 0 ? (
            <EmptyState wizard="confused" title="Nenhum volume com esse nome" actions={<Button onClick={() => setQuery("")}>Limpar busca</Button>}>
              Confira a grafia ou busque por outra parte do título.
            </EmptyState>
          ) : view === "covers" ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3">
              {cards.map((card) => (
                <VolumeTile key={card.collection.id} card={card} />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {cards.map(({ collection, chapterCount, cover, progress = 0 }) => (
                <li key={collection.id}>
                  <Link
                    to={collectionPath("volume", collection.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      actions.openCollectionMenu(collection, { x: event.clientX, y: event.clientY });
                    }}
                    className="flex items-center gap-4 px-2 py-2 text-sm hover:bg-hover"
                  >
                    <Cover title={collection.title} source={cover} className="w-8 rounded-sm" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{collection.title}</span>
                    <span className="w-24 text-right text-mute tabular-nums max-sm:hidden">
                      {chapterCount} {chapterCount === 1 ? "capítulo" : "capítulos"}
                    </span>
                    <ProgressBar value={progress} className="w-28 max-sm:hidden" />
                    <span className="w-10 text-right text-mute tabular-nums">{progress}%</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
