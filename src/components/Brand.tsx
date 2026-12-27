// Traçados gerados por design/logo/aplicar.cjs.
const hat = "M70 92L116 26C134 4 170 4 194 32C172 30 162 40 168 54L186 92Z M30 104H226A10 10 0 0 1 226 124H30A10 10 0 0 1 30 104Z";
const book = "M134 202C152 188 180 184 212 188V212C184 214 156 228 134 250Z M122 202C104 188 76 184 44 188V212C72 214 100 228 122 250Z";
const glasses = "M66 156a26 26 0 1 1 52 0a26 26 0 1 1 -52 0ZM78 156a14 14 0 1 0 28 0a14 14 0 1 0 -28 0ZM138 156a26 26 0 1 1 52 0a26 26 0 1 1 -52 0ZM150 156a14 14 0 1 0 28 0a14 14 0 1 0 -28 0ZM117 151H139V161H117Z";
const compact = "M58 96L110 24C132 2 176 2 202 36C178 34 170 44 176 58L196 96H232A14 14 0 0 1 232 124H24A14 14 0 0 1 24 96Z M137 210C156 198 184 194 220 196V226C188 228 160 238 137 254Z M119 210C100 198 72 194 36 196V226C68 228 96 238 119 254Z";
const compactGlasses = "M58 160a30 30 0 1 1 60 0a30 30 0 1 1 -60 0ZM73 160a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM138 160a30 30 0 1 1 60 0a30 30 0 1 1 -60 0ZM153 160a15 15 0 1 0 30 0a15 15 0 1 0 -30 0ZM117 153H139V167H117Z";
const wideGlasses = "M60 157a30 30 0 1 1 60 0a30 30 0 1 1 -60 0ZM70 157a20 20 0 1 0 40 0a20 20 0 1 0 -40 0ZM136 157a30 30 0 1 1 60 0a30 30 0 1 1 -60 0ZM146 157a20 20 0 1 0 40 0a20 20 0 1 0 -40 0ZM119 152H137V162H119Z";
const word = "M0 32H36V176H100V208H0ZM114 86h34v122h-34ZM111 50a20 20 0 1 1 40 0a20 20 0 1 1 -40 0ZM168 28h34v180h-34ZM168 146a62 62 0 1 1 124 0a62 62 0 1 1 -124 0ZM202 146a28 28 0 1 0 56 0a28 28 0 1 0 -56 0ZM308 86h34v122h-34ZM308 146A62 62 0 0 1 402.85 93.42L384.84 122.25A28 28 0 0 0 342 146ZM414 86h34v122h-34ZM411 50a20 20 0 1 1 40 0a20 20 0 1 1 -40 0ZM462 146a62 62 0 1 1 124 0a62 62 0 1 1 -124 0ZM496 146a28 28 0 1 0 56 0a28 28 0 1 0 -56 0Z";
const dot = "M596 188a20 20 0 1 1 40 0a20 20 0 1 1 -40 0Z";

type Props = { className?: string };

/** Símbolo com o nome. O nome acessível vem do próprio desenho. */
export function BrandLogo({ className }: Props) {
  return (
    <svg viewBox="0 0 944 256" role="img" aria-label="Librio" className={className}>
      <path d={hat + book} className="fill-accent" />
      <path d={glasses} className="fill-mark" />
      <g transform="translate(292)">
        <path d={word} className="fill-ink" />
        <path d={dot} className="fill-mark" />
      </g>
    </svg>
  );
}

/** Símbolo com traços reforçados, para 32 px ou menos. */
export function BrandSymbolSmall({ className }: Props) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={className}>
      <path d={compact} className="fill-accent" />
      <path d={compactGlasses} className="fill-mark" />
    </svg>
  );
}

export function BrandSymbol({ className }: Props) {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" className={className}>
      <path d={hat + book} className="fill-accent" />
      <path d={glasses} className="fill-mark" />
    </svg>
  );
}

/** O mago como personagem: um olho aberto, outro cerrado e o chapéu torto. */
export function ConfusedWizard({ className }: Props) {
  return (
    <svg viewBox="-12 -24 280 296" aria-hidden="true" className={className}>
      <path d={hat} transform="translate(0 -11) rotate(-8 128 114)" className="fill-accent" />
      <path d={book} transform="translate(0 9)" className="fill-accent" />
      <path d={wideGlasses} className="fill-mark" />
      <path d="M80 157a10 10 0 1 1 20 0a10 10 0 1 1 -20 0ZM155 153H177V161H155Z" className="fill-accent" />
    </svg>
  );
}
