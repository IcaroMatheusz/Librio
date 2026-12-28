/** Uma página na tela, com o lugar que ela ocupava quando foi vista pela última vez. */
export interface PlacedPage {
  node: HTMLElement;
  rect: DOMRect;
}

const DURATION = 560;

/** Guarda as páginas de uma folha e onde elas estão, para virá-las depois que a folha sair da tela. */
export function placePages(sheet: HTMLElement): PlacedPage[] {
  return [...sheet.querySelectorAll<HTMLElement>(":scope > [data-page]")]
    .map((node) => ({ node, rect: node.getBoundingClientRect() }))
    .sort((a, b) => a.rect.left - b.rect.left);
}

/** Copia uma página da folha nova. O canvas de um PDF não leva o desenho na cópia, então ele é redesenhado. */
function copyPage(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement;
  const from = node.querySelectorAll("canvas");
  copy.querySelectorAll("canvas").forEach((canvas, index) => {
    const source = from[index];
    if (!source?.width) return;
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext("2d")?.drawImage(source, 0, 0);
  });
  return copy;
}

function place(layer: HTMLElement, origin: DOMRect, rect: DOMRect, content: HTMLElement) {
  const holder = document.createElement("div");
  Object.assign(holder.style, {
    position: "absolute",
    left: `${rect.left - origin.left}px`,
    top: `${rect.top - origin.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    backfaceVisibility: "hidden",
    willChange: "transform",
  });
  Object.assign(content.style, { position: "absolute", inset: "0", margin: "0" });
  holder.append(content);
  layer.append(holder);
  return holder;
}

/** Sombra que cresce na página enquanto ela gira, mais escura perto da lombada. */
function shadow(holder: HTMLElement, spine: "left" | "right") {
  const shade = document.createElement("div");
  Object.assign(shade.style, {
    position: "absolute",
    inset: "0",
    background: `linear-gradient(${spine === "left" ? "90deg" : "270deg"}, rgb(0 0 0 / 0.55), rgb(0 0 0 / 0.15) 60%, rgb(0 0 0 / 0.05))`,
    opacity: "0",
  });
  holder.append(shade);
  return shade;
}

/**
 * Folhear: a página que sai gira presa à lombada e mostra a de baixo; na folha dupla,
 * a página nova do outro lado desce sobre a antiga, como num livro.
 * `forward` é o sentido na tela: verdadeiro quando a página da direita vai para a esquerda.
 * Devolve uma função que tira a animação na hora.
 */
export function flipPage({ host, from, to, forward }: { host: HTMLElement; from: PlacedPage[]; to: HTMLElement; forward: boolean }) {
  if (!from.length) return () => {};
  const origin = host.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.dataset.readerLayer = "";
  const width = Math.max(...from.map(({ rect }) => rect.width));
  Object.assign(layer.style, {
    position: "absolute",
    inset: "0",
    zIndex: "4",
    pointerEvents: "none",
    overflow: "hidden",
    perspective: `${Math.round(width * 2.4)}px`,
  });
  host.append(layer);

  const turning = forward ? from[from.length - 1] : from[0];
  const resting = from.length > 1 ? (forward ? from[0] : from[from.length - 1]) : undefined;
  const restingHolder = resting && place(layer, origin, resting.rect, resting.node);
  const turningHolder = place(layer, origin, turning.rect, turning.node);
  turningHolder.style.transformOrigin = forward ? "left center" : "right center";
  const turningShade = shadow(turningHolder, forward ? "left" : "right");
  const half = DURATION / 2;
  const animations: Animation[] = [
    turningHolder.animate([{ transform: "rotateY(0deg)" }, { transform: `rotateY(${forward ? -90 : 90}deg)` }], {
      duration: half,
      easing: "cubic-bezier(0.45, 0, 0.75, 0.6)",
      fill: "forwards",
    }),
    turningShade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: half, easing: "ease-in", fill: "forwards" }),
  ];

  // Na folha dupla nova, a página do lado de onde a antiga veio desce em cima dela.
  const fresh = placePages(to);
  const landing = fresh.length > 1 ? (forward ? fresh[0] : fresh[fresh.length - 1]) : undefined;
  const timer = window.setTimeout(() => {
    if (!landing) {
      restingHolder?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: "forwards" });
      return;
    }
    const landingHolder = place(layer, origin, landing.node.getBoundingClientRect(), copyPage(landing.node));
    landingHolder.style.transformOrigin = forward ? "right center" : "left center";
    const landingShade = shadow(landingHolder, forward ? "right" : "left");
    animations.push(
      landingHolder.animate([{ transform: `rotateY(${forward ? 90 : -90}deg)` }, { transform: "rotateY(0deg)" }], {
        duration: half,
        easing: "cubic-bezier(0.25, 0.4, 0.55, 1)",
        fill: "forwards",
      }),
      landingShade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: half, easing: "ease-out", fill: "forwards" }),
    );
  }, half);
  const done = window.setTimeout(() => layer.remove(), DURATION + 20);

  return () => {
    window.clearTimeout(timer);
    window.clearTimeout(done);
    animations.forEach((animation) => animation.cancel());
    layer.remove();
  };
}
