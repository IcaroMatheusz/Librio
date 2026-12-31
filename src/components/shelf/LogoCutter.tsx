import { useEffect, useRef, useState } from "react";

import { cutBackground } from "../../shelf/logoCut";
import { Button } from "../../ui/controls";

/** Em porcentagem da capa. */
interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MAX_WIDTH = 1400;
const edges = [
  ["x", "Esquerda"],
  ["y", "Topo"],
  ["width", "Largura"],
  ["height", "Altura"],
] as const;

function fit(area: Area): Area {
  const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
  const x = clamp(area.x, 0, 95);
  const y = clamp(area.y, 0, 97);
  return { x, y, width: clamp(area.width, 5, 100 - x), height: clamp(area.height, 3, 100 - y) };
}

/** Marca a logo na capa e apaga o fundo em volta das letras. */
export function LogoCutter({ cover, busy, onCut }: { cover: Blob; busy: boolean; onCut: (image: Blob) => void }) {
  const [image, setImage] = useState<{ url: string; bitmap: ImageBitmap }>();
  const [area, setArea] = useState<Area>({ x: 5, y: 3, width: 90, height: 25 });
  const [tolerance, setTolerance] = useState(25);
  const [empty, setEmpty] = useState(false);
  const start = useRef<{ x: number; y: number }>(undefined);
  const preview = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let active = true;
    const url = URL.createObjectURL(cover);
    const loading = createImageBitmap(cover);
    void loading.then((bitmap) => active && setImage({ url, bitmap }), () => undefined);
    return () => {
      active = false;
      URL.revokeObjectURL(url);
      void loading.then((bitmap) => bitmap.close(), () => undefined);
    };
  }, [cover]);

  useEffect(() => {
    if (!image) return;
    // Espera o arraste assentar: apagar o fundo passa por todos os pontos do recorte.
    const timer = window.setTimeout(() => {
      const { bitmap } = image;
      const width = Math.max(1, Math.round((area.width / 100) * bitmap.width));
      const height = Math.max(1, Math.round((area.height / 100) * bitmap.height));
      const scale = Math.min(1, MAX_WIDTH / width);
      const cut = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      const context = cut.getContext("2d", { willReadFrequently: true })!;
      context.drawImage(bitmap, (area.x / 100) * bitmap.width, (area.y / 100) * bitmap.height, width, height, 0, 0, cut.width, cut.height);
      const pixels = context.getImageData(0, 0, cut.width, cut.height);
      const box = cutBackground(pixels, tolerance);
      setEmpty(!box);
      const canvas = preview.current;
      if (!canvas) return;
      canvas.width = box?.width ?? 1;
      canvas.height = box?.height ?? 1;
      if (box) canvas.getContext("2d")!.putImageData(pixels, -box.x, -box.y);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [area, image, tolerance]);

  if (!image) return <p role="status" className="mt-4 text-sm text-soft">Abrindo a capa…</p>;

  const point = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 100, y: ((event.clientY - box.top) / box.height) * 100 };
  };

  return (
    <section aria-label="Recortar logo da capa" className="mt-4 grid gap-5 border-t border-line pt-4 sm:grid-cols-[16rem_1fr]">
      <div>
        <p className="mb-2 text-sm text-soft">Arraste sobre a capa para marcar a logo.</p>
        <div
          className="relative cursor-crosshair touch-none overflow-hidden rounded-lg select-none"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            start.current = point(event);
          }}
          onPointerMove={(event) => {
            const from = start.current;
            if (!from) return;
            const to = point(event);
            if (Math.abs(to.x - from.x) < 2 && Math.abs(to.y - from.y) < 2) return;
            const x = Math.max(0, Math.min(from.x, to.x));
            const y = Math.max(0, Math.min(from.y, to.y));
            setArea(fit({ x, y, width: Math.min(100, Math.max(from.x, to.x)) - x, height: Math.min(100, Math.max(from.y, to.y)) - y }));
          }}
          onPointerUp={() => (start.current = undefined)}
          onPointerCancel={() => (start.current = undefined)}
        >
          <img src={image.url} alt="Capa da obra" draggable={false} className="block w-full" />
          <span
            aria-hidden="true"
            className="absolute border-2 border-[#FEE685] shadow-[0_0_0_999px_rgb(0_0_0/0.5)]"
            style={{ left: `${area.x}%`, top: `${area.y}%`, width: `${area.width}%`, height: `${area.height}%` }}
          />
        </div>
      </div>
      <div className="min-w-0">
        <div className="flex h-40 items-center justify-center rounded-xl bg-[linear-gradient(115deg,#211D30,#32274F_65%,#2B1F24)] p-4">
          <canvas ref={preview} role="img" aria-label="Prévia da logo" className="max-h-full max-w-full" />
        </div>
        <Range label={tolerance ? `Tirar o fundo: ${tolerance}%` : "Tirar o fundo: não"} value={tolerance} max={100} onChange={setTolerance} />
        <div className="grid grid-cols-2 gap-x-4">
          {edges.map(([name, label]) => (
            <Range key={name} label={label} value={Math.round(area[name])} max={100} onChange={(value) => setArea(fit({ ...area, [name]: value }))} />
          ))}
        </div>
        {empty && <p role="alert" className="mt-2 text-sm text-danger">Não sobrou nada no recorte. Diminua “Tirar o fundo”.</p>}
        <Button
          variant="primary"
          className="mt-4"
          busy={busy}
          disabled={empty}
          onClick={() => preview.current?.toBlob((blob) => blob && onCut(blob), "image/png")}
        >
          Usar este recorte
        </Button>
      </div>
    </section>
  );
}

function Range({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (value: number) => void }) {
  return (
    <label className="mt-3 block text-[13px] font-semibold text-soft">
      {label}
      <input type="range" min={0} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} className="mt-1 w-full accent-accent" />
    </label>
  );
}
