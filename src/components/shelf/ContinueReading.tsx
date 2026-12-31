import { useMemo } from "react";
import { BookOpen, EyeOff, MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { recordReading } from "@shared/readingHistory";

import { useShelfActions } from "../../shelf/actionsContext";
import { contextTitle, readPath } from "../../shelf/reading";
import { resumeItems, type ResumeItem } from "../../shelf/resume";
import { useShelf } from "../../shelf/shelfContext";
import { progressKeyOf } from "../../shelf/shelfData";
import { IconButton, ProgressBar } from "../../ui/controls";
import { anchorBelow } from "../../ui/styles";
import { Cover } from "../Cover";
import { BannerImage } from "./Banner";
import { TitleLogo } from "./TitleLogo";

/** A leitura mais recente aberta sobre a mesa, com as demais ao alcance. */
export function ContinueReading() {
  const shelf = useShelf();
  const actions = useShelfActions();
  const [first, ...others] = useMemo(() => resumeItems(shelf, 7), [shelf]);
  if (!first) return null;

  const place = ({ entry, context, isNext }: ResumeItem) => {
    const { page, pageCount, percent } = entry.checkpoint;
    if (isNext) return `Próxima edição${context ? ` de ${contextTitle(shelf, context) ?? "sua leitura"}` : ""}`;
    return page && pageCount ? `Página ${page} de ${pageCount}` : `${percent}% lido`;
  };
  const collection = first.context && first.context.kind !== "category" ? contextTitle(shelf, first.context) : undefined;

  const { banner, bannerFrame, logo } = first.entry.editorial;

  return (
    <section aria-labelledby="continue-title" className="relative isolate mt-6 grid gap-6 rounded-2xl bg-[linear-gradient(115deg,#211D30,#32274F_65%,#2B1F24)] p-5 text-white lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:p-6">
      {banner && (
        <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden rounded-2xl">
          <BannerImage source={banner} frame={bannerFrame} />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(23_20_34/0.92),rgb(23_20_34/0.62)_50%,rgb(23_20_34/0.86)_80%)]" />
        </div>
      )}
      <h2 id="continue-title" className="sr-only">
        Continuar lendo
      </h2>
      <div className="flex min-w-0 items-center gap-5 sm:gap-7">
        <Link to={readPath(first.entry, first.context)} aria-label={`Ler ${first.entry.title}`} className="shrink-0 transition-transform duration-200 hover:-translate-y-1">
          <Cover entry={first.entry} className="w-28 shadow-md shadow-black/30 sm:w-36" />
        </Link>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-3 text-xl leading-tight font-extrabold tracking-tight sm:text-2xl">
            <TitleLogo source={logo} title={first.entry.title} className="max-h-24 max-w-[min(100%,20rem)]" />
          </h3>
          <p className="mt-1.5 truncate text-sm text-slate-200">
            {[collection, first.entry.detail].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-4 text-sm font-semibold text-[#FEE685] tabular-nums">{place(first)}</p>
          {!first.isNext && (
            <span aria-hidden="true" className="mt-2 block h-1 max-w-sm overflow-hidden rounded-full bg-white/20">
              <span className="block h-full rounded-full bg-[#FEE685]" style={{ width: `${first.entry.checkpoint.percent}%` }} />
            </span>
          )}
          <div className="mt-5 flex items-center gap-2">
            <Link
              to={readPath(first.entry, first.context)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#FEE685] px-5 text-sm font-bold text-[#302347] transition-[filter] duration-150 hover:brightness-105 focus-visible:outline-white"
            >
              <BookOpen aria-hidden="true" size={17} />
              {first.isNext ? "Começar" : "Continuar"}
            </Link>
            <IconButton
              label={`Ações de ${first.entry.title}`}
              icon={MoreHorizontal}
              className="text-white! hover:bg-white/10"
              onClick={(event) => actions.openWorkMenu(first.entry, anchorBelow(event.currentTarget))}
            />
          </div>
        </div>
      </div>
      {others.length > 0 && (
        <ul className="grid content-center gap-0.5 sm:grid-cols-2 lg:grid-cols-1">
          {others.slice(0, 4).map((item) => (
            <li key={item.entry.key} className="group/row relative">
              <Link to={readPath(item.entry, item.context)} className="flex items-center gap-3 rounded-lg p-1.5 pr-10 hover:bg-white/10 focus-visible:outline-white">
                <Cover entry={item.entry} className="w-8 rounded-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.entry.title}</span>
                  <span className="block truncate text-xs text-slate-300 tabular-nums">{place(item)}</span>
                  {!item.isNext && <ProgressBar value={item.entry.checkpoint.percent} className="mt-1.5 bg-white/20! *:bg-[#FEE685]!" />}
                </span>
              </Link>
              <IconButton
                label={`Tirar ${item.entry.title} de Continuar lendo`}
                icon={EyeOff}
                className="absolute top-1/2 right-1 size-8! -translate-y-1/2 text-slate-300! opacity-0 group-hover/row:opacity-100 hover:bg-white/10 focus-visible:opacity-100"
                onClick={() =>
                  void recordReading(progressKeyOf(item.source), { ...item.source.checkpoint, hidden: true }).then(shelf.reload)
                }
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
