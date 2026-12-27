// Gerado por design/logo/aplicar-expressoes.cjs. Não edite à mão.
import type { ReactNode } from "react";

const hat = "M70 92L116 26C134 4 170 4 194 32C172 30 162 40 168 54L186 92Z M30 104H226A10 10 0 0 1 226 124H30A10 10 0 0 1 30 104Z";
const book = "M134 202C152 188 180 184 212 188V212C184 214 156 228 134 250Z M122 202C104 188 76 184 44 188V212C72 214 100 228 122 250Z";

export type WizardMood = "neutral" | "reading" | "happy" | "winking" | "confused" | "angry" | "sad" | "sleeping";

const moods: Record<WizardMood, ReactNode> = {
  neutral: (
    <>
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g>
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M-25 0a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M-25 0a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z"/>
      </g>
      <path strokeLinecap="butt" d="M114 157H142"/>
      </g>
      <g>
      <g transform="translate(90 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z"/>
      </g>
      <g transform="translate(166 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z"/>
      </g>
      </g>
      </g>
    </>
  ),
  reading: (
    <>
      <g transform="translate(0 3)">
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      </g>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g transform="translate(0 8)">
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M-26 -9H26C27 13 15 25 0 25S-27 13 -26 -9Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M-26 -9H26C27 13 15 25 0 25S-27 13 -26 -9Z"/>
      </g>
      <path strokeLinecap="butt" d="M114 152H142"/>
      </g>
      <g className="wizard-read">
      <g transform="translate(90 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-8 7a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z"/>
      </g>
      <g transform="translate(166 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-8 7a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z"/>
      </g>
      </g>
      </g>
    </>
  ),
  happy: (
    <>
      <g transform="translate(0 -11) rotate(-4 128 114)">
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      </g>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g transform="translate(0 -3)">
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M-28 20C-34 -8 -21 -27 0 -27S34 -8 28 20Q0 6 -28 20Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M-28 20C-34 -8 -21 -27 0 -27S34 -8 28 20Q0 6 -28 20Z"/>
      </g>
      <path strokeLinecap="butt" d="M116 153H140"/>
      </g>
      <g>
      <g transform="translate(90 157)">
      <path fill="none" className="stroke-accent" strokeWidth="6.5" strokeLinecap="round" d="M-10 -1A10 10 0 0 1 10 -1"/>
      </g>
      <g transform="translate(166 157)">
      <path fill="none" className="stroke-accent" strokeWidth="6.5" strokeLinecap="round" d="M-10 -1A10 10 0 0 1 10 -1"/>
      </g>
      </g>
      </g>
    </>
  ),
  winking: (
    <>
      <g transform="translate(0 -3) rotate(5 128 114)">
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      </g>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g transform="rotate(4 128 157)">
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M-25 0a25 25 0 1 0 50 0a25 25 0 1 0 -50 0Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M-26 9Q-6 -15 26 0"/>
      </g>
      <path strokeLinecap="butt" d="M114 157H142"/>
      </g>
      <g>
      <g transform="translate(90 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-7 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z"/>
      </g>
      </g>
      </g>
    </>
  ),
  confused: (
    <>
      <g transform="translate(0 -17) rotate(9 128 114)">
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      </g>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g transform="translate(0 -5) rotate(-6 128 157)">
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(88 157)">
      <path d="M-31 0a31 31 0 1 0 62 0a31 31 0 1 0 -62 0Z"/>
      </g>
      <g transform="translate(168 157) scale(-1 1)">
      <path d="M-22 -7H22C22 9 12 16 0 16S-22 9 -22 -7Z"/>
      </g>
      <path strokeLinecap="butt" d="M117 157H146"/>
      </g>
      <g>
      <g transform="translate(88 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-6 -3a9 9 0 1 0 18 0a9 9 0 1 0 -18 0Z"/>
      </g>
      <g transform="translate(168 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-6 3a6 6 0 1 0 12 0a6 6 0 1 0 -12 0Z"/>
      </g>
      </g>
      </g>
    </>
  ),
  angry: (
    <>
      <g transform="translate(0 7)">
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      </g>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g transform="translate(0 2)">
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M-26 -19L26 -3C26 15 14 25 0 25C-17 25 -28 8 -26 -19Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M-26 -19L26 -3C26 15 14 25 0 25C-17 25 -28 8 -26 -19Z"/>
      </g>
      <path strokeLinecap="butt" d="M114 160H142"/>
      </g>
      <g>
      <g transform="translate(90 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-3 8a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z"/>
      </g>
      <g transform="translate(166 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-13 8a8 8 0 1 0 16 0a8 8 0 1 0 -16 0Z"/>
      </g>
      </g>
      </g>
    </>
  ),
  sad: (
    <>
      <g transform="translate(0 4) rotate(3 128 114)">
      <path className="fill-accent" fillRule="evenodd" d={hat}/>
      </g>
      <g transform="translate(0 9)">
      <path className="fill-accent" fillRule="evenodd" d={book}/>
      </g>
      <g transform="translate(0 5)">
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M26 -19L-26 -3C-26 15 -14 25 0 25C17 25 28 8 26 -19Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M26 -19L-26 -3C-26 15 -14 25 0 25C17 25 28 8 26 -19Z"/>
      </g>
      <path strokeLinecap="butt" d="M114 150H142"/>
      </g>
      <g>
      <g transform="translate(90 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-4 9a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z"/>
      </g>
      <g transform="translate(166 157)">
      <path className="fill-accent" fillRule="evenodd" d="M-10 9a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z"/>
      </g>
      </g>
      </g>
    </>
  ),
  sleeping: (
    <>
      <g className="wizard-breathe">
      <g transform="translate(-2 28) rotate(14 128 150)">
      <path className="fill-accent" fillRule="evenodd" d="M70 92L104 44C122 16 158 10 188 28C214 44 226 66 224 92C210 72 194 62 176 64L186 92ZM30 104H226A10 10 0 0 1 226 124H30A10 10 0 0 1 30 104Z"/>
      <g fill="none" className="stroke-mark" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(90 157)">
      <path d="M-27 -13Q0 -3 27 -13C30 11 16 26 0 26S-30 11 -27 -13Z"/>
      </g>
      <g transform="translate(166 157) scale(-1 1)">
      <path d="M-27 -13Q0 -3 27 -13C30 11 16 26 0 26S-30 11 -27 -13Z"/>
      </g>
      <path strokeLinecap="butt" d="M115 150H141"/>
      </g>
      <g>
      <g transform="translate(90 157)">
      <path fill="none" className="stroke-accent" strokeWidth="6.5" strokeLinecap="round" d="M-9 5A9 9 0 0 0 9 5"/>
      </g>
      <g transform="translate(166 157)">
      <path fill="none" className="stroke-accent" strokeWidth="6.5" strokeLinecap="round" d="M-9 5A9 9 0 0 0 9 5"/>
      </g>
      </g>
      </g>
      </g>
      <path className="fill-accent" fillRule="evenodd" d="M122 236C108 216 64 200 2 204V236C52 232 98 242 122 268Z M134 238C160 226 206 224 254 212V244C210 254 164 254 134 268Z"/>
      <g className="wizard-snore">
      <path className="fill-mark" fillRule="evenodd" d="M206 24h18v4.86l-10.799999999999999 8.280000000000001h10.799999999999999v4.86h-18v-4.86l10.799999999999999 -8.280000000000001h-10.799999999999999Z"/>
      <path className="fill-mark" fillRule="evenodd" d="M232 -10h26v7.0200000000000005l-15.6 11.96h15.6v7.0200000000000005h-26v-7.0200000000000005l15.6 -11.96h-15.6Z"/>
      </g>
    </>
  ),
};

/** O mago como personagem. Decorativo: o texto ao lado precisa dizer o mesmo. Use a partir de 64 px. */
export function Wizard({ mood, className }: { mood: WizardMood; className?: string }) {
  return (
    <svg viewBox="-12 -24 280 296" aria-hidden="true" className={className}>
      {moods[mood]}
    </svg>
  );
}
