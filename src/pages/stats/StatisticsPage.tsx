import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import {
  listActivity,
  localDate,
  periodLabels,
  shiftDate,
  summarizeActivity,
  type Activity,
  type Period,
} from "@shared/readingActivity";

import { useAuth } from "../../contexts/useAuth";
import { EmptyState, Segmented } from "../../ui/controls";

const dayLabel = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit" });
const monthTitle = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const integer = new Intl.NumberFormat("pt-BR");
const days = (count: number) => `${integer.format(count)} ${count === 1 ? "dia" : "dias"}`;

function elapsed(milliseconds: number) {
  const minutes = Math.round(milliseconds / 60_000);
  if (minutes < 1) return `${Math.round(milliseconds / 1000)} s`;
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

interface Bucket {
  key: string;
  tick: string;
  name: string;
  value: number;
}

export default function StatisticsPage() {
  const { accountId } = useAuth();
  const [period, setPeriod] = useState<Period>("month30");
  const [data, setData] = useState<{ records: Activity[]; today: Date }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    listActivity(accountId).then(
      (records) => active && setData({ records, today: new Date() }),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [accountId]);

  const summary = useMemo(() => data && summarizeActivity(data.records, period, data.today), [data, period]);
  const all = useMemo(() => data && summarizeActivity(data.records, "all", data.today), [data]);

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-5 pb-16 sm:px-7">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-extrabold tracking-tight">Estatísticas de leitura</h1>
        <Segmented
          label="Período"
          className="max-w-full overflow-x-auto"
          value={period}
          onChange={setPeriod}
          options={periodLabels.map(({ key, label }) => ({ value: key, label }))}
        />
      </header>
      {failed ? (
        <EmptyState wizard="sad" title="Estatísticas indisponíveis">Não foi possível ler o histórico deste aparelho. Reabra o Librio e tente de novo.</EmptyState>
      ) : !data || !summary || !all ? (
        <p role="status" className="mt-10 text-sm text-mute">Somando suas leituras…</p>
      ) : !summary.duration ? (
        <EmptyState wizard={data.records.length ? "sleeping" : "reading"} title={data.records.length ? "Sem leituras neste período" : "Sua próxima leitura começa aqui"}>
          {data.records.length
            ? "Escolha outro período para ver seu histórico."
            : "O Librio registra o tempo ativo e as páginas lidas neste aparelho, mesmo sem internet. Abra uma obra para começar."}
        </EmptyState>
      ) : (
        <Report summary={summary} all={all} period={period} today={data.today} />
      )}
    </div>
  );
}

type Summary = ReturnType<typeof summarizeActivity>;

function buckets(summary: Summary, all: Summary, period: Period, today: Date): { title: string; items: Bucket[] } {
  if (period === "year" || period === "all") {
    const first = period === "year" ? `${today.getFullYear()}-01` : [...summary.months.keys()].sort()[0];
    const [year, month] = first.split("-").map(Number);
    const count = (today.getFullYear() - year) * 12 + today.getMonth() - (month - 1) + 1;
    const shown = Math.min(count, 24);
    return {
      title: count > shown ? "Tempo por mês, últimos 24 meses" : "Tempo por mês",
      items: Array.from({ length: shown }, (_, index) => {
        const date = new Date(today.getFullYear(), today.getMonth() - shown + 1 + index, 1);
        const key = localDate(date).slice(0, 7);
        return { key, tick: monthLabel.format(date).replace(". de ", " "), name: monthTitle.format(date), value: summary.months.get(key) ?? 0 };
      }),
    };
  }
  const count = period === "month" ? today.getDate() : period === "month30" ? 30 : 7;
  return {
    title: period === "today" ? "Tempo por dia, última semana" : "Tempo por dia",
    items: Array.from({ length: count }, (_, index) => {
      const date = shiftDate(today, index - count + 1);
      const key = localDate(date);
      return {
        key,
        tick: count <= 7 ? weekday.format(date).replace(".", "") : dayLabel.format(date).replace(" de ", " ").replace(".", ""),
        name: dayLabel.format(date),
        value: all.days.get(key) ?? 0,
      };
    }),
  };
}

function Report({ summary, all, period, today }: { summary: Summary; all: Summary; period: Period; today: Date }) {
  const chart = buckets(summary, all, period, today);
  const facts = [
    ["Páginas lidas", integer.format(summary.pages)],
    ["Dias com leitura", integer.format(summary.days.size)],
    ["Média por dia", elapsed(summary.average)],
    ["Páginas relidas", integer.format(summary.rereads)],
    ["Obras iniciadas", integer.format(summary.started)],
    ["Quadrinhos concluídos", integer.format(summary.comics)],
    ["Livros concluídos", integer.format(summary.books)],
    ["Sequência atual", days(summary.current)],
    ["Maior sequência", days(summary.longest)],
  ];
  const longestWork = Math.max(1, ...summary.mostRead.map(({ duration }) => duration));
  return (
    <div className="mt-6 space-y-10">
      <section aria-label="Resumo do período" className="grid gap-x-12 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-center">
        <p>
          <span className="block text-4xl font-extrabold tracking-tight">{elapsed(summary.duration)}</span>
          <span className="mt-1 block text-sm text-mute">de leitura no período</span>
        </p>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-2.5 text-sm sm:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
              <dt className="text-mute">{label}</dt>
              <dd className="font-bold whitespace-nowrap tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="time-title">
        <h2 id="time-title" className="text-lg font-bold">
          {chart.title}
        </h2>
        <TimeBars key={period} items={chart.items} />
      </section>

      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-2">
        <section aria-labelledby="works-title">
          <h2 id="works-title" className="text-lg font-bold">
            Obras mais lidas
          </h2>
          <ol className="mt-3 space-y-3">
            {summary.mostRead.map(({ title, duration, completed }, index) => (
              <li key={index}>
                <Bar label={title} value={elapsed(duration)} share={duration / longestWork} done={completed} />
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="formats-title">
          <h2 id="formats-title" className="text-lg font-bold">
            Tempo por formato
          </h2>
          <ul className="mt-3 space-y-3">
            {summary.formats.map(([format, duration]) => (
              <li key={format}>
                <Bar label={format.toUpperCase()} value={elapsed(duration)} share={duration / summary.duration} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="calendar-title">
        <h2 id="calendar-title" className="text-lg font-bold">
          Últimos seis meses
        </h2>
        <ActivityGrid all={all} today={today} />
      </section>

      <p className="max-w-[70ch] text-[13px] leading-relaxed text-mute">
        As páginas contam em PDF, CBR e CBZ; EPUB entra com tempo e conclusão. O histórico é deste aparelho e não é enviado para a nuvem.
      </p>
    </div>
  );
}

function Bar({ label, value, share, done }: { label: string; value: string; share: number; done?: boolean }) {
  return (
    <>
      <span className="flex items-baseline justify-between gap-4 text-sm">
        <span className="min-w-0 truncate font-medium">
          {label}
          {done && (
            <span className="ml-2 inline-flex items-center gap-1 text-xs text-good">
              <Check aria-hidden="true" size={12} />
              Lida
            </span>
          )}
        </span>
        <span className="shrink-0 text-mute tabular-nums">{value}</span>
      </span>
      <span aria-hidden="true" className="mt-1.5 block h-2">
        <span className="block h-full rounded-r-sm bg-accent" style={{ width: `${Math.max(0.5, share * 100)}%` }} />
      </span>
    </>
  );
}

/** Escala com no máximo três divisões e passos fáceis de ler. */
function scale(max: number) {
  const minutes = max / 60_000;
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 180, 300, 600, 1200, 3000, 6000].find((value) => minutes / value <= 3) ?? Math.ceil(minutes / 180) * 60;
  const lines = Math.max(1, Math.ceil(minutes / step));
  return { top: lines * step * 60_000, ticks: Array.from({ length: lines + 1 }, (_, index) => index * step * 60_000) };
}

function TimeBars({ items }: { items: Bucket[] }) {
  const [active, setActive] = useState<number>();
  const { top, ticks } = scale(Math.max(60_000, ...items.map(({ value }) => value)));
  const every = Math.ceil(items.length / 8);
  const shown = active === undefined ? undefined : items[active];
  return (
    <figure className="mt-4">
      <div className="flex gap-3">
        <div aria-hidden="true" className="relative h-44 w-12 shrink-0 text-right text-xs text-mute tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(tick / top) * 100}%` }}>
              {tick ? elapsed(tick) : "0"}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-44" onPointerLeave={() => setActive(undefined)}>
            {ticks.map((tick) => (
              <span key={tick} aria-hidden="true" className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(tick / top) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex">
              {items.map((item, index) => (
                <button
                  key={item.key}
                  type="button"
                  tabIndex={index === (active ?? items.length - 1) ? 0 : -1}
                  aria-label={`${item.name}: ${elapsed(item.value)}`}
                  onPointerEnter={() => setActive(index)}
                  onFocus={() => setActive(index)}
                  onBlur={() => setActive(undefined)}
                  onKeyDown={(event) => {
                    const move = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                    const sibling = move > 0 ? event.currentTarget.nextElementSibling : move < 0 ? event.currentTarget.previousElementSibling : null;
                    if (sibling instanceof HTMLElement) sibling.focus();
                  }}
                  className={`flex h-full min-w-0 flex-1 cursor-default! items-end justify-center px-px ${index === active ? "bg-hover" : ""}`}
                >
                  <span className="block w-full max-w-6 rounded-t bg-accent" style={{ height: item.value ? `max(3px, ${(item.value / top) * 100}%)` : 0 }} />
                </button>
              ))}
            </div>
            {shown && active !== undefined && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2 z-10 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm"
                style={{
                  left: `${((active + 0.5) / items.length) * 100}%`,
                  transform: `translateX(${active < items.length / 6 ? "0" : active > (items.length * 5) / 6 ? "-100%" : "-50%"})`,
                }}
              >
                <span className="font-bold tabular-nums">{elapsed(shown.value)}</span> <span className="text-mute">{shown.name}</span>
              </span>
            )}
          </div>
          <div aria-hidden="true" className="mt-2 flex text-xs text-mute">
            {items.map((item, index) => (
              <span key={item.key} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
                {(items.length - 1 - index) % every === 0 ? <span>{item.tick}</span> : null}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="w-fit rounded font-semibold text-accent-text">Ver em tabela</summary>
        <table className="mt-2 w-full max-w-sm text-left tabular-nums">
          <thead className="sr-only">
            <tr>
              <th>Quando</th>
              <th>Tempo</th>
            </tr>
          </thead>
          <tbody>
            {items
              .filter(({ value }) => value > 0)
              .map((item) => (
                <tr key={item.key} className="border-b border-line">
                  <td className="py-1.5 text-soft">{item.name}</td>
                  <td className="py-1.5 text-right">{elapsed(item.value)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

const shades = ["bg-hover", "bg-accent/35", "bg-accent/65", "bg-accent"];

function ActivityGrid({ all, today }: { all: Summary; today: Date }) {
  const weeks = 26;
  const sinceMonday = (today.getDay() + 6) % 7;
  const start = shiftDate(today, -(weeks - 1) * 7 - sinceMonday);
  const level = (time: number) => (time <= 0 ? 0 : time < 15 * 60_000 ? 1 : time < 45 * 60_000 ? 2 : 3);
  const columns = Array.from({ length: weeks }, (_, week) => Array.from({ length: 7 }, (_, day) => shiftDate(start, week * 7 + day)));
  return (
    <div className="mt-4 overflow-x-auto pb-1">
      <div className="flex w-max gap-[3px]" role="img" aria-label={`${days([...all.days.keys()].filter((key) => key >= localDate(start)).length)} com leitura nos últimos seis meses`}>
        <div className="mr-1.5 grid grid-rows-[1.25rem_repeat(7,1rem)] gap-[3px] text-[11px] leading-4 text-mute">
          {["", "seg", "", "qua", "", "sex", "", ""].map((name, index) => (
            <span key={index}>{name}</span>
          ))}
        </div>
        {columns.map((week, index) => {
          const newMonth = week.find((date) => date.getDate() === 1);
          return (
            <div key={index} className="grid w-4 grid-rows-[1.25rem_repeat(7,1rem)] gap-[3px]">
              <span className="text-[11px] whitespace-nowrap text-mute">
                {newMonth && newMonth <= today ? newMonth.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") : ""}
              </span>
              {week.map((date) => {
                if (date > today) return <span key={date.getTime()} />;
                const time = all.days.get(localDate(date)) ?? 0;
                return <span key={date.getTime()} title={`${dayLabel.format(date)}: ${time ? elapsed(time) : "sem leitura"}`} className={`rounded-[3px] ${shades[level(time)]}`} />;
              })}
            </div>
          );
        })}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mute">
        {["Sem leitura", "Até 15 min", "15 a 45 min", "Mais de 45 min"].map((name, index) => (
          <span key={name} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-3 rounded-[3px] ${shades[index]}`} />
            {name}
          </span>
        ))}
      </p>
    </div>
  );
}
