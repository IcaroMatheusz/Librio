import { nextView, progressLabel, shownView, type ProgressFacts, type ProgressView } from "@shared/progressViews";

/** Cada clique troca o que o rodapé conta: tempo, capítulo, porcentagem ou o que falta. */
export function ProgressChip({
  facts,
  view,
  basis,
  onView,
}: {
  facts: ProgressFacts;
  view: ProgressView;
  basis?: string;
  onView: (view: ProgressView) => void;
}) {
  const shown = shownView(view, facts);
  return (
    <button
      type="button"
      onClick={() => onView(nextView(shown, facts))}
      title={`${basis ? `${basis}. ` : ""}Clique para trocar o que aparece aqui.`}
      className="rounded-full border border-line px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-soft tabular-nums hover:bg-hover hover:text-ink"
    >
      {progressLabel(shown, facts)}
    </button>
  );
}
