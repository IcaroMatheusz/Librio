import type { DesktopUpdateStatusName } from "../../shared/desktop";
import { Wizard, type WizardMood } from "./Wizard";

const moods: Record<DesktopUpdateStatusName, WizardMood> = {
  idle: "neutral",
  checking: "neutral",
  "up-to-date": "winking",
  available: "reading",
  downloading: "reading",
  downloaded: "happy",
  error: "confused",
  unsupported: "neutral",
};

const BOOKS = ["bg-accent", "bg-gold", "bg-control"];
const CONFETTI = Array.from({ length: 18 }, (_, index) => ({
  left: `${(index * 37 + 6) % 100}%`,
  animationDelay: `${-((index * 0.61) % 3.2)}s`,
  color: BOOKS[index % BOOKS.length],
}));

/** O maguinho no aviso de atualização: procura, lê enquanto os livros chegam e comemora no fim. */
export function UpdateScene({ status }: { status: DesktopUpdateStatusName }) {
  const receiving = status === "available" || status === "downloading";
  return (
    <div aria-hidden="true" className="relative mb-4 flex h-44 items-end justify-center overflow-hidden rounded-xl border-b-4 border-accent bg-desk">
      {receiving &&
        BOOKS.map((color, index) => (
          <span key={color} className={`update-book ${color}`} style={{ animationDelay: `${index * -1.4}s` }} />
        ))}
      {status === "downloaded" &&
        CONFETTI.map(({ color, ...style }) => <span key={style.left} className={`update-confetti ${color}`} style={style} />)}
      <div key={moods[status]} className={`relative update-wizard-${moods[status]}`}>
        <Wizard mood={moods[status]} className="block w-36" />
      </div>
    </div>
  );
}
