import { useEffect, useRef, useState } from "react";
import { ImageOff, LoaderCircle } from "lucide-react";

import type { Box } from "./balloons/types";
import type { PageSize } from "./imageSize";
import { pixelWidth } from "./layout";
import type { PageSource } from "./pageSource";

interface PageViewProps {
  source: PageSource;
  index: number;
  size: PageSize;
}

/** Com `crop`, `size` é o tamanho da parte cortada; a página inteira passa por trás, deslocada. */
export function PageView({ source, index, size, crop }: PageViewProps & { crop?: Box }) {
  const [failed, setFailed] = useState(false);
  const full = crop ? { width: Math.round(size.width / crop.width), height: Math.round(size.height / crop.height) } : size;
  return (
    <div
      data-page={index + 1}
      style={{ width: size.width, height: size.height }}
      className={`relative shrink-0 bg-white/[0.03] ${crop ? "overflow-hidden" : ""}`}
    >
      <div
        className="absolute"
        style={{
          left: crop ? -Math.round(crop.x * full.width) : 0,
          top: crop ? -Math.round(crop.y * full.height) : 0,
          width: full.width,
          height: full.height,
        }}
      >
        {failed ? (
          <p role="alert" className="flex size-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-mute">
            <ImageOff aria-hidden="true" size={26} />
            Não foi possível mostrar a página {index + 1}. O arquivo pode estar danificado neste trecho.
          </p>
        ) : source.image ? (
          <ImagePage source={source} index={index} onFail={() => setFailed(true)} />
        ) : (
          <CanvasPage source={source} index={index} size={full} onFail={() => setFailed(true)} />
        )}
      </div>
    </div>
  );
}

function ImagePage({ source, index, onFail }: { source: PageSource; index: number; onFail: () => void }) {
  const [url, setUrl] = useState<string>();
  const fail = useRef(onFail);
  useEffect(() => {
    let active = true;
    source.image!(index).then(
      (next) => active && setUrl(next),
      () => active && fail.current(),
    );
    return () => {
      active = false;
    };
  }, [index, source]);
  return url ? (
    <img
      src={url}
      alt={`Página ${index + 1}`}
      // A troca espera a imagem pronta: a página nova não pisca em branco.
      decoding="sync"
      draggable={false}
      onError={onFail}
      className="block size-full select-none"
    />
  ) : null;
}

function CanvasPage({ source, index, size, onFail }: PageViewProps & { onFail: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawn = useRef(false);
  const [ready, setReady] = useState(false);
  const fail = useRef(onFail);
  const width = pixelWidth(size.width);
  useEffect(() => {
    let active = true;
    // Durante zoom ou redimensionamento, a última imagem é ampliada até o traço final.
    const timer = window.setTimeout(
      () => {
        source.canvas!(index, width).then(
          (page) => {
            const canvas = ref.current;
            if (!active || !canvas) return;
            canvas.width = page.width;
            canvas.height = page.height;
            canvas.getContext("2d")?.drawImage(page, 0, 0);
            drawn.current = true;
            setReady(true);
          },
          () => active && !drawn.current && fail.current(),
        );
      },
      drawn.current ? 140 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [index, source, width]);
  return (
    <>
      <canvas ref={ref} role="img" aria-label={`Página ${index + 1}`} className={`block size-full ${ready ? "bg-white" : ""}`} />
      {!ready && (
        <span aria-hidden="true" className="page-wait absolute inset-0 grid place-items-center text-[#8b93a7]">
          <LoaderCircle size={28} className="animate-spin" />
        </span>
      )}
    </>
  );
}
