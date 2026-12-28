import { useEffect, useState } from "react";

import { contentBox } from "./balloons/panels";
import type { Box } from "./balloons/types";
import type { PageSource } from "./pageSource";

/** A miniatura já tem detalhe suficiente para achar a margem vazia. */
async function measure(source: PageSource, index: number): Promise<Box> {
  const image = new Image();
  image.src = await source.thumbnail(index);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  return contentBox(context.getImageData(0, 0, canvas.width, canvas.height));
}

/**
 * Corte de bordas: mede a área com desenho das páginas pedidas. Enquanto uma
 * página não foi medida, ela aparece inteira.
 */
export function useCrops(source: PageSource, wanted: readonly number[], enabled: boolean) {
  const [crops, setCrops] = useState<ReadonlyMap<number, Box>>(() => new Map());
  const list = enabled ? wanted.join() : "";

  useEffect(() => {
    if (!list) return;
    let active = true;
    void (async () => {
      for (const index of list.split(",").map(Number)) {
        if (!active) return;
        if (crops.has(index)) continue;
        const box = await measure(source, index).catch(() => ({ x: 0, y: 0, width: 1, height: 1 }));
        if (active) setCrops((current) => new Map(current).set(index, box));
      }
    })();
    return () => {
      active = false;
    };
    // As medidas já feitas continuam valendo; só a lista de páginas reinicia a fila.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, source]);

  return (index: number) => (enabled ? crops.get(index) : undefined);
}
