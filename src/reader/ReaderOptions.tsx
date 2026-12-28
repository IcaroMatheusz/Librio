import { Hand } from "lucide-react";
import { tapLayoutDetails, tapLayoutLabels, tapLayouts } from "@shared/tapZones";

import { Segmented, Switch } from "../ui/controls";
import { PanelGroup } from "./ReaderChrome";
import { MAX_DIM, SCROLL_SPEEDS, type ReaderSettings } from "./readerSettings";

type Props = { settings: ReaderSettings; update: (change: Partial<ReaderSettings>) => void };

/** Onde cada toque leva. Os quadrinhos e os livros usam o mesmo desenho. */
export function TouchOptions({ settings, update, onPreview }: Props & { onPreview: () => void }) {
  const { tapLayout, tapInverted } = settings;
  return (
    <PanelGroup label="Toques na página">
      <Segmented
        label="Toques na página"
        className="w-full"
        value={tapLayout}
        onChange={(value) => {
          update({ tapLayout: value });
          onPreview();
        }}
        options={tapLayouts.map((value) => ({ value, label: tapLayoutLabels[value] }))}
      />
      <p className="mt-1.5 text-xs leading-snug text-mute">{tapLayoutDetails[tapLayout]}</p>
      <Switch label="Inverter voltar e avançar" checked={tapInverted} onChange={(value) => update({ tapInverted: value })} />
      <button
        type="button"
        onClick={onPreview}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-medium text-soft hover:bg-hover"
      >
        <Hand aria-hidden="true" size={16} />
        Mostrar as zonas na página
      </button>
    </PanelGroup>
  );
}

/** O navegador não muda o brilho da tela, então uma camada preta faz esse papel. */
export function DimOption({ settings, update }: Props) {
  const percent = Math.round(settings.dim * 100);
  return (
    <PanelGroup label={`Escurecer a tela: ${percent ? `${percent}%` : "desligado"}`}>
      <input
        type="range"
        min={0}
        max={MAX_DIM * 100}
        step={5}
        value={percent}
        aria-label="Escurecer a tela"
        aria-valuetext={percent ? `${percent}%` : "Desligado"}
        onChange={(event) => update({ dim: Number(event.target.value) / 100 })}
        className="w-full accent-accent"
      />
    </PanelGroup>
  );
}

export function ScrollSpeedOption({ settings, update }: Props) {
  return (
    <PanelGroup label={`Rolagem automática: ${settings.scrollSpeed} px por segundo`}>
      <input
        type="range"
        min={SCROLL_SPEEDS.min}
        max={SCROLL_SPEEDS.max}
        step={5}
        value={settings.scrollSpeed}
        aria-label="Velocidade da rolagem automática"
        onChange={(event) => update({ scrollSpeed: Number(event.target.value) })}
        className="w-full accent-accent"
      />
      <p className="mt-1.5 text-xs leading-snug text-mute">Ligue e desligue no botão de play da barra ou com a tecla A.</p>
    </PanelGroup>
  );
}

export function ComfortOptions({ settings, update, editions }: Props & { editions: boolean }) {
  return (
    <>
      <Switch
        label="Esconder os controles sozinho"
        detail="Desligado, eles só somem com um clique no centro ou a tecla H."
        checked={settings.autoHide}
        onChange={(value) => update({ autoHide: value })}
      />
      {editions && (
        <Switch
          label="Mostrar a próxima edição ao terminar"
          detail="Desligado, a próxima edição abre direto."
          checked={settings.betweenEditions}
          onChange={(value) => update({ betweenEditions: value })}
        />
      )}
    </>
  );
}

/** Destaque do balão: brilho lilás em volta do recorte, ou só um contorno com a página borrada. */
export function BalloonLookOption({ settings, update }: Props) {
  return (
    <>
      <PanelGroup label="Destaque">
        <Segmented
          label="Destaque do balão"
          className="w-full"
          value={settings.balloonLook}
          onChange={(value) => update({ balloonLook: value })}
          options={[
            { value: "glow", label: "Luz" },
            { value: "blur", label: "Desfoque" },
          ]}
        />
        <p className="mt-1.5 text-xs leading-snug text-mute">
          {settings.balloonLook === "glow"
            ? "Um brilho lilás acompanha o contorno do balão."
            : "Só uma faixa em volta do balão fica borrada. O resto da página continua nítido."}
        </p>
      </PanelGroup>
      <Switch
        label="Escurecer em volta"
        detail="Deixa o resto da página na sombra enquanto o balão aparece."
        checked={settings.balloonShade}
        onChange={(value) => update({ balloonShade: value })}
      />
    </>
  );
}

const progressChoices = [
  { value: "time", label: "Tempo" },
  { value: "left", label: "Páginas" },
  { value: "percent", label: "Porcentagem" },
] as const;

/** O que o chip do rodapé mostra primeiro. Um clique nele continua trocando a visão. */
export function ProgressOption({ settings, update, basis }: Props & { basis?: string }) {
  const value = progressChoices.some((choice) => choice.value === settings.progressView) ? settings.progressView : "time";
  return (
    <PanelGroup label="Rodapé mostra">
      <Segmented
        label="Rodapé mostra"
        className="w-full"
        value={value}
        onChange={(progressView) => update({ progressView })}
        options={progressChoices.map((choice) => ({ ...choice }))}
      />
      <p className="mt-1.5 text-xs leading-snug text-mute">
        {value !== "time"
          ? "Um clique no chip do rodapé troca entre tempo, páginas e porcentagem."
          : basis === "Ritmo médio"
            ? "O tempo restante usa um ritmo médio até conhecer o seu."
            : "O tempo restante é calculado pelo seu ritmo de leitura."}
      </p>
    </PanelGroup>
  );
}
