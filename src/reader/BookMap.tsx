import { Dialog } from "../ui/controls";

/**
 * Mapa do livro: cada capítulo com o quanto já foi lido e quanto tempo leva,
 * como o mapa do KOReader. Um clique abre o capítulo.
 */
export function BookMap({
  titles,
  starts,
  lengths,
  word,
  secondsPerWord,
  onPick,
  onClose,
}: {
  titles: readonly string[];
  starts: readonly number[];
  lengths: readonly number[];
  word: number;
  secondsPerWord: number;
  onPick: (chapter: number) => void;
  onClose: () => void;
}) {
  return (
    <Dialog wide title={`Mapa do livro (${titles.length} capítulos)`} onClose={onClose}>
      <ol className="space-y-1">
        {titles.map((title, index) => {
          const length = lengths[index];
          const read = length ? Math.max(0, Math.min(1, (word - starts[index]) / length)) : word >= starts[index] ? 1 : 0;
          const current = word >= starts[index] && word < starts[index] + Math.max(1, length);
          const minutes = Math.max(1, Math.round((length * secondsPerWord) / 60));
          return (
            <li key={index}>
              <button
                type="button"
                aria-current={current ? "location" : undefined}
                onClick={() => onPick(index)}
                className={`grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-lg px-2 py-2 text-left hover:bg-hover ${
                  current ? "bg-tint" : ""
                }`}
              >
                <span className="text-sm font-semibold text-mute tabular-nums">{index + 1}</span>
                <span className={`truncate text-sm font-semibold ${current ? "text-accent-text" : "text-ink"}`}>{title}</span>
                <span className="text-xs text-mute tabular-nums">
                  {length ? `${minutes} min` : "sem texto"}
                </span>
                <span aria-hidden="true" className="col-start-2 col-end-4 h-1.5 overflow-hidden rounded-full bg-track">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${read * 100}%` }} />
                </span>
                <span className="sr-only">{read >= 1 ? "Lido" : read > 0 ? `${Math.round(read * 100)}% lido` : "Não lido"}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </Dialog>
  );
}
