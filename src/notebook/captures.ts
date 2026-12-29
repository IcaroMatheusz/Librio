import type { PageSource } from "../reader/pageSource";

/** Imagem do livro como arquivo. Passa por <img> para aceitar também SVG e imagens sem tipo declarado. */
export async function captureImage(url: string): Promise<Blob> {
  const image = new Image();
  image.src = url;
  await image.decode();
  // Desenhos vetoriais podem não ter tamanho próprio.
  const width = image.naturalWidth || 2000;
  const height = image.naturalHeight || Math.round((width * (image.height || 3)) / (image.width || 4));
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")!.drawImage(image, 0, 0, width, height);
  return canvas.convertToBlob({ type: "image/webp", quality: 0.95 });
}

/** Uma ou duas páginas lado a lado, na ordem em que aparecem na tela. */
export async function capturePages(source: PageSource, pages: readonly number[]): Promise<Blob> {
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const page of pages) bitmaps.push(await source.bitmap(page));
    const height = Math.max(...bitmaps.map((bitmap) => bitmap.height));
    const widths = bitmaps.map((bitmap) => Math.round((bitmap.width / bitmap.height) * height));
    const canvas = new OffscreenCanvas(widths.reduce((sum, width) => sum + width, 0), height);
    const context = canvas.getContext("2d")!;
    let left = 0;
    bitmaps.forEach((bitmap, index) => {
      context.drawImage(bitmap, left, 0, widths[index], height);
      left += widths[index];
    });
    return await canvas.convertToBlob({ type: "image/webp", quality: 0.95 });
  } finally {
    bitmaps.forEach((bitmap) => bitmap.close());
  }
}
