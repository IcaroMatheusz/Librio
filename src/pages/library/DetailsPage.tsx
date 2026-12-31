import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ExternalLink, Image as ImageIcon, LayoutGrid, Layers, List, MoreHorizontal, Pencil } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { aggregateProgress, type Collection, type Editorial, type ReadingContext } from "@shared/organization";
import { catalogReference } from "@shared/publicBibliography";

import { Cover } from "../../components/Cover";
import { BannerImage } from "../../components/shelf/Banner";
import { TitleLogo } from "../../components/shelf/TitleLogo";
import { ShelfTile } from "../../components/shelf/ShelfTile";
import { NotebookPanel } from "../../notebook/NotebookPanel";
import { useNotebook } from "../../notebook/useNotebook";
import { useShelfActions } from "../../shelf/actionsContext";
import { canRead, collectionPath, defaultContext, nextEdition, readPath } from "../../shelf/reading";
import { useShelf } from "../../shelf/shelfContext";
import type { ShelfEntry } from "../../shelf/shelfData";
import { Button, EmptyState, IconButton, ProgressBar, Segmented } from "../../ui/controls";
import { anchorBelow } from "../../ui/styles";
import { formatBytes } from "../../utils/formatBytes";

export default function DetailsPage({ kind }: { kind: "work" | "series" | "volume" }) {
  const { id = "" } = useParams();
  const shelf = useShelf();
  if (kind === "work") {
    const entry = shelf.lookup.get(id);
    return entry ? <WorkDetails key={entry.key} entry={entry} /> : <Missing />;
  }
  const groups = kind === "series" ? shelf.series : shelf.volumeCollections;
  // Links antigos usavam o id do volume na nuvem, sem prefixo.
  const group = groups.find((item) => item.id === id) ?? groups.find((item) => item.id === `remote-volume:${id}`);
  return group ? <CollectionDetails key={group.id} group={group} /> : <Missing />;
}

function Missing() {
  const { ready, refreshing } = useShelf();
  const navigate = useNavigate();
  if (!ready || refreshing) return <p role="status" className="p-10 text-sm text-mute">Abrindo…</p>;
  return (
    <EmptyState wizard="sad" title="Isto não está mais na estante" actions={<Button variant="primary" onClick={() => navigate("/library")}>Voltar à estante</Button>}>
      A obra ou coleção pode ter sido removida, ou pertence a outra conta.
    </EmptyState>
  );
}

function Hero({
  editorial,
  title,
  cover,
  coverEntry,
  facts,
  reading,
  context,
  progress,
  onMenu,
  onEdit,
  onBanner,
}: {
  editorial: Editorial;
  title: string;
  cover?: string;
  coverEntry?: ShelfEntry;
  facts: (string | undefined | false)[];
  reading?: ShelfEntry;
  context?: ReadingContext;
  progress?: number;
  onMenu: (element: Element) => void;
  onEdit: () => void;
  onBanner?: () => void;
}) {
  const navigate = useNavigate();
  const reference = catalogReference(editorial.reference);
  const started = reading && reading.checkpoint.percent > 0 && reading.checkpoint.percent < 100;
  const issue = [editorial.publisher, editorial.date || editorial.year].filter(Boolean).join(" · ");
  return (
    <header className="relative isolate overflow-hidden bg-[linear-gradient(115deg,#211D30,#32274F_65%,#2B1F24)] text-white">
      {editorial.banner && (
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <BannerImage source={editorial.banner} frame={editorial.bannerFrame} />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(23_20_34/0.94),rgb(23_20_34/0.8)_55%,rgb(23_20_34/0.5))]" />
        </div>
      )}
      <div className="mx-auto max-w-[1480px] px-4 pt-3 pb-7 sm:px-7">
        <Button
          variant="quiet"
          icon={ArrowLeft}
          className="-ml-3 text-white/85! hover:bg-white/10 hover:text-white!"
          onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/library"))}
        >
          Voltar
        </Button>
        <div className="mt-3 flex flex-col gap-6 sm:flex-row sm:items-end sm:gap-8">
          <Cover entry={coverEntry} title={title} source={cover} className="w-32 shadow-md shadow-black/40 sm:w-44 lg:w-52" />
          <div className="min-w-0 flex-1">
            <h1 className="max-w-4xl text-2xl leading-tight font-extrabold tracking-tight break-words sm:text-3xl lg:text-4xl">
              <TitleLogo source={editorial.logo} title={title} className="max-h-36 max-w-[min(100%,28rem)]" />
            </h1>
            {editorial.author && <p className="mt-2 text-base text-white/95">{editorial.author}</p>}
            <p className="mt-2 text-sm text-slate-200">{facts.filter(Boolean).join(" · ")}</p>
            {issue && <p className="mt-0.5 text-sm text-slate-200">{issue}</p>}
            {progress !== undefined && progress > 0 && (
              <div className="mt-5 max-w-sm">
                <p className="mb-1.5 text-sm font-semibold text-[#FEE685] tabular-nums">{progress}% lido</p>
                <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-white/20">
                  <span className="block h-full rounded-full bg-[#FEE685]" style={{ width: `${progress}%` }} />
                </span>
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {reading && canRead(reading) && (
                <Link
                  to={readPath(reading, context)}
                  className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg bg-[#FEE685] px-5 text-sm font-bold text-[#302347] transition-[filter] duration-150 hover:brightness-105 focus-visible:outline-white"
                >
                  <BookOpen aria-hidden="true" size={17} className="shrink-0" />
                  {started ? "Continuar" : reading.checkpoint.percent >= 100 ? "Ler de novo" : "Ler"}
                </Link>
              )}
              <Button icon={Pencil} onClick={onEdit} className="min-h-10! border-white/35! text-white! hover:bg-white/10!">
                Editar
              </Button>
              {onBanner && (
                <Button icon={ImageIcon} onClick={onBanner} className="min-h-10! border-white/35! text-white! hover:bg-white/10!">
                  Banner e logo
                </Button>
              )}
              {reference && (
                <a
                  href={reference}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-white/90 hover:bg-white/10"
                >
                  <ExternalLink aria-hidden="true" size={16} />
                  Open Library
                </a>
              )}
              <IconButton
                label="Mais ações"
                icon={MoreHorizontal}
                aria-haspopup="menu"
                className="text-white! hover:bg-white/10!"
                onClick={(event) => onMenu(event.currentTarget)}
              />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

function Description({ text }: { text?: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  const long = text.length > 420;
  return (
    <section aria-labelledby="about-title" className="max-w-[72ch]">
      <h2 id="about-title" className="text-lg font-bold">
        Sobre
      </h2>
      <p className={`mt-2 text-[15px] leading-relaxed whitespace-pre-line text-soft ${long && !expanded ? "line-clamp-4" : ""}`}>{text}</p>
      {long && (
        <button type="button" onClick={() => setExpanded(!expanded)} className="mt-1.5 rounded text-sm font-semibold text-accent-text hover:underline">
          {expanded ? "Recolher" : "Ler tudo"}
        </button>
      )}
    </section>
  );
}

function WorkDetails({ entry }: { entry: ShelfEntry }) {
  const shelf = useShelf();
  const actions = useShelfActions();
  const navigate = useNavigate();
  const access = useNotebook(entry.key);
  const { editorial, checkpoint, device, cloud } = entry;
  const collections = [...shelf.series, ...shelf.volumeCollections].filter(({ members }) =>
    members.some(({ work }) => shelf.lookup.get(work)?.key === entry.key),
  );
  const place = [
    device?.available && "Neste computador",
    cloud && "Na nuvem",
    entry.offline && !device?.available && "Disponível sem internet",
  ].filter(Boolean);
  const facts: [string, string | undefined | null | false][] = [
    ["Formato", entry.format.toUpperCase()],
    ["Páginas", entry.format !== "epub" && checkpoint.pageCount ? String(checkpoint.pageCount) : undefined],
    ["Posição", checkpoint.page && checkpoint.pageCount && checkpoint.percent < 100 ? `Página ${checkpoint.page} de ${checkpoint.pageCount}` : undefined],
    ["Última leitura", checkpoint.lastReadAt ? new Date(checkpoint.lastReadAt).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" }) : undefined],
    ["Onde está", place.join(" · ") || "Arquivo não encontrado"],
    ["Tamanho", formatBytes(device?.file_size ?? cloud?.file_size ?? 0)],
    ["Pasta", device?.folder],
    ["Categoria", entry.category],
    ["Série", [editorial.series, editorial.issue && `#${editorial.issue}`, editorial.run].filter(Boolean).join(" · ")],
    ["Ilustração", editorial.illustrator],
    ["Idioma", editorial.language],
    ["ISBN", editorial.isbn],
  ];
  return (
    <article>
      <Hero
        editorial={editorial}
        title={entry.title}
        coverEntry={entry}
        cover={entry.cover}
        facts={[entry.format.toUpperCase(), entry.offline ? "Disponível sem internet" : cloud ? "Na nuvem" : "Arquivo não encontrado", entry.category]}
        reading={entry}
        context={defaultContext(shelf, entry)}
        progress={checkpoint.percent}
        onEdit={() => actions.editWork(entry)}
        onBanner={() => actions.editBanner(entry)}
        onMenu={(element) => actions.openWorkMenu(entry, anchorBelow(element))}
      />
      <div className="mx-auto grid max-w-[1480px] gap-x-14 gap-y-9 px-4 pt-8 pb-16 sm:px-7 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-9">
          <Description text={editorial.description} />
          <section aria-labelledby="notes-title">
            <h2 id="notes-title" className="mb-3 text-lg font-bold">
              Anotações
            </h2>
            <NotebookPanel
              maps
              access={access}
              format={entry.format}
              onOpen={canRead(entry) ? ({ place }) => navigate(readPath(entry, defaultContext(shelf, entry), undefined, place)) : undefined}
            />
          </section>
          <section aria-labelledby="collections-title">
            <h2 id="collections-title" className="text-lg font-bold">
              Séries e volumes
            </h2>
            {collections.length ? (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {collections.map((group) => (
                  <li key={group.id}>
                    <Link to={collectionPath(group.kind, group.id)} className="flex items-center gap-3 rounded-lg bg-surface px-3.5 py-3 text-sm font-semibold hover:bg-raised">
                      <Layers aria-hidden="true" size={17} className="shrink-0 text-accent-text" />
                      <span className="min-w-0 flex-1 truncate">{group.title}</span>
                      <span className="text-xs font-normal text-mute">{group.kind === "series" ? "Série" : "Volume"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-mute">Esta obra ainda não faz parte de nenhuma coleção.</p>
            )}
            <Button icon={Layers} className="mt-3" onClick={() => actions.addToVolume([entry])}>
              Pôr em um volume
            </Button>
          </section>
        </div>
        <section aria-labelledby="facts-title">
          <h2 id="facts-title" className="text-lg font-bold">
            Ficha
          </h2>
          <dl className="mt-3 divide-y divide-line text-sm">
            {facts.map(
              ([name, value]) =>
                value && (
                  <div key={name} className="flex justify-between gap-5 py-2.5">
                    <dt className="shrink-0 text-mute">{name}</dt>
                    <dd className="min-w-0 text-right break-words">{value}</dd>
                  </div>
                ),
            )}
          </dl>
        </section>
      </div>
    </article>
  );
}

function CollectionDetails({ group }: { group: Collection }) {
  const shelf = useShelf();
  const actions = useShelfActions();
  const isSeries = group.kind === "series";
  const [view, setView] = useState<"covers" | "list">(isSeries ? "covers" : "list");
  const context: ReadingContext = { kind: group.kind, id: group.id };
  const members = useMemo(
    () => [
      ...new Map(
        group.members.map((member) => {
          const entry = shelf.lookup.get(member.work);
          return [entry?.key ?? member.work, { ...member, entry }] as const;
        }),
      ).values(),
    ],
    [group.members, shelf.lookup],
  );
  const available = members.flatMap(({ entry }) => (entry ? [entry] : []));
  const missing = members.length - available.length;
  const next = nextEdition(available);
  const noun = isSeries ? (members.length === 1 ? "edição" : "edições") : members.length === 1 ? "capítulo" : "capítulos";
  const numberOf = (index: number, issue?: string) => (issue ? `#${issue}` : isSeries ? undefined : `${index + 1}.`);
  const finished = available.filter(({ checkpoint }) => checkpoint.percent >= 100).length;

  return (
    <article>
      <Hero
        editorial={group}
        title={group.title}
        coverEntry={available.find(({ cover }) => cover) ?? available[0]}
        cover={group.cover || available.find(({ cover }) => cover)?.cover}
        facts={[isSeries ? "Série" : "Volume", `${members.length} ${noun}`, finished > 0 && `${finished} ${finished === 1 ? "lida" : "lidas"}`]}
        reading={next}
        context={context}
        progress={aggregateProgress(available.map(({ checkpoint }) => checkpoint.percent))}
        onEdit={() => actions.editCollection(group)}
        onMenu={(element) => actions.openCollectionMenu(group, anchorBelow(element))}
      />
      <div className="mx-auto max-w-[1480px] space-y-9 px-4 pt-8 pb-16 sm:px-7">
        <Description text={group.description} />
        <section aria-labelledby="editions-title">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="editions-title" className="text-lg font-bold">
              {isSeries ? "Edições" : "Capítulos"}
            </h2>
            <Segmented
              label="Exibição"
              value={view}
              onChange={setView}
              options={[
                { value: "covers", label: "Capas", icon: LayoutGrid },
                { value: "list", label: "Lista", icon: List },
              ]}
            />
          </div>
          {members.length === 0 ? (
            <EmptyState wizard="neutral" title="Ainda sem obras" actions={<Button variant="primary" onClick={() => actions.editCollection(group)}>Escolher obras</Button>}>
              Escolha as edições e arraste para definir a ordem de leitura.
            </EmptyState>
          ) : view === "covers" ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(148px,28vw),1fr))] gap-x-5 gap-y-6">
              {members.map(
                ({ entry, issue }, index) =>
                  entry && <ShelfTile key={entry.key} entry={entry} label={numberOf(index, issue)} to={readPath(entry, context)} />,
              )}
            </div>
          ) : (
            <ol className="divide-y divide-line border-y border-line">
              {members.map(
                ({ entry, issue }, index) =>
                  entry && (
                    <li
                      key={entry.key}
                      className="group/row relative"
                      onContextMenu={(event) => {
                        event.preventDefault();
                        actions.openWorkMenu(entry, { x: event.clientX, y: event.clientY });
                      }}
                    >
                      <Link to={readPath(entry, context)} className="flex items-center gap-4 py-2 pr-12 pl-2 text-sm hover:bg-hover">
                        <span className="w-9 shrink-0 text-right text-mute tabular-nums">{issue ? `#${issue}` : index + 1}</span>
                        <Cover entry={entry} className="w-8 rounded-sm" />
                        <span className="min-w-0 flex-1 truncate font-semibold">
                          {entry.title}
                          {entry.key === next?.key && <span className="ml-2 text-xs font-semibold text-accent-text">A seguir</span>}
                        </span>
                        <ProgressBar value={entry.checkpoint.percent} className="w-28 max-sm:hidden" />
                        <span className="w-20 text-right text-xs text-mute tabular-nums">
                          {entry.checkpoint.percent >= 100 ? "Lida" : entry.checkpoint.percent > 0 ? `${entry.checkpoint.percent}%` : "Não iniciada"}
                        </span>
                      </Link>
                      <IconButton
                        label={`Ações de ${entry.title}`}
                        icon={MoreHorizontal}
                        className="absolute top-1/2 right-1.5 -translate-y-1/2"
                        onClick={(event) => actions.openWorkMenu(entry, anchorBelow(event.currentTarget))}
                      />
                    </li>
                  ),
              )}
            </ol>
          )}
          {missing > 0 && (
            <p className="mt-4 text-sm text-mute">
              {missing === 1 ? "Uma obra desta coleção não está" : `${missing} obras desta coleção não estão`} neste aparelho nem na nuvem.
            </p>
          )}
        </section>
      </div>
    </article>
  );
}
