import type { Balloon, Box } from "./types";

const ANALYSIS = 200;
const TOLERANCE = 46;
const OUTLINE = 3;

/**
 * Recorta o balão pelo contorno; sem contorno claro, usa um retângulo arredondado.
 * Um quadro (`shaped` desligado) sai como o retângulo que ele é.
 */
export function cutOut(page: ImageBitmap, box: Box, shaped = true): Balloon {
  const margin = 0.006 * page.width;
  const left = Math.max(0, Math.floor(box.x * page.width - margin));
  const top = Math.max(0, Math.floor(box.y * page.height - margin));
  const right = Math.min(page.width, Math.ceil((box.x + box.width) * page.width + margin));
  const bottom = Math.min(page.height, Math.ceil((box.y + box.height) * page.height + margin));
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d")!;
  context.drawImage(page, left, top, width, height, 0, 0, width, height);
  if (!shaped) {
    return {
      box,
      x: left / page.width,
      y: top / page.height,
      width: width / page.width,
      height: height / page.height,
      picture: canvas.transferToImageBitmap(),
    };
  }
  context.globalCompositeOperation = "destination-in";
  const shape = outline(page, left, top, width, height);
  if (shape) {
    context.imageSmoothingQuality = "high";
    context.drawImage(shape, 0, 0, width, height);
  } else {
    context.beginPath();
    context.roundRect(0, 0, width, height, Math.min(width, height) * 0.12);
    context.fill();
  }
  return {
    box,
    x: left / page.width,
    y: top / page.height,
    width: width / page.width,
    height: height / page.height,
    picture: canvas.transferToImageBitmap(),
  };
}

function outline(page: ImageBitmap, left: number, top: number, width: number, height: number) {
  const scale = Math.min(1, ANALYSIS / Math.max(width, height));
  const W = Math.max(8, Math.round(width * scale));
  const H = Math.max(8, Math.round(height * scale));
  const size = W * H;
  const canvas = new OffscreenCanvas(W, H);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(page, left, top, width, height, 0, 0, W, H);
  const image = context.getImageData(0, 0, W, H);
  const { data } = image;

  // A cor mais comum no miolo é o fundo do balão.
  const bins = new Map<number, number[]>();
  for (let y = Math.floor(H * 0.15); y < H * 0.85; y++) {
    for (let x = Math.floor(W * 0.15); x < W * 0.85; x++) {
      const k = (y * W + x) * 4;
      const key = ((data[k] >> 5) << 6) | ((data[k + 1] >> 5) << 3) | (data[k + 2] >> 5);
      const bin = bins.get(key) ?? [0, 0, 0, 0];
      bin[0]++;
      for (let c = 0; c < 3; c++) bin[c + 1] += data[k + c];
      bins.set(key, bin);
    }
  }
  const top1 = [...bins.values()].sort((a, b) => b[0] - a[0])[0];
  if (!top1) return undefined;
  const color = top1.slice(1).map((sum) => sum / top1[0]);
  const paper = new Uint8Array(size);
  for (let k = 0; k < size; k++) {
    if (color.every((value, c) => Math.abs(data[k * 4 + c] - value) < TOLERANCE)) paper[k] = 1;
  }

  // A maior área dessa cor é o balão.
  const label = new Int32Array(size);
  const stack: number[] = [];
  let best = 0;
  let bestArea = 0;
  const flood = (start: number, id: number, open: (k: number) => boolean) => {
    let area = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const k = stack.pop()!;
      area++;
      const x = k % W;
      for (const next of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) {
        if (next < 0 || next >= size || label[next] !== 0 || !open(next)) continue;
        label[next] = id;
        stack.push(next);
      }
    }
    return area;
  };
  let id = 0;
  for (let k = 0; k < size; k++) {
    if (!paper[k] || label[k] !== 0) continue;
    const area = flood(k, ++id, (next) => paper[next] === 1);
    if (area > bestArea) {
      bestArea = area;
      best = id;
    }
  }
  if (!best) return undefined;

  // Tudo o que não se alcança por fora, como as letras, pertence ao balão.
  const inside = new Uint8Array(size);
  for (let k = 0; k < size; k++) inside[k] = label[k] === best ? 1 : 0;
  label.fill(0);
  const border: number[] = [];
  for (let x = 0; x < W; x++) border.push(x, (H - 1) * W + x);
  for (let y = 1; y < H - 1; y++) border.push(y * W, y * W + W - 1);
  let leaks = 0;
  for (const k of border) {
    if (inside[k]) leaks++;
    else if (label[k] === 0) flood(k, 1, (next) => inside[next] === 0);
  }
  if (leaks > border.length * 0.4) return undefined;

  let area = 0;
  for (let k = 0; k < size; k++) {
    inside[k] = label[k] === 0 ? 1 : 0;
    area += inside[k];
  }
  if (area < size * 0.45) return undefined;

  // Inclui o traço preto em volta.
  for (let k = 0; k < size; k++) data[k * 4 + 3] = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!inside[y * W + x]) continue;
      for (let dy = -OUTLINE; dy <= OUTLINE; dy++) {
        for (let dx = -OUTLINE; dx <= OUTLINE; dx++) {
          if (dx * dx + dy * dy > OUTLINE * OUTLINE + 1) continue;
          const px = x + dx;
          const py = y + dy;
          if (px >= 0 && py >= 0 && px < W && py < H) data[(py * W + px) * 4 + 3] = 255;
        }
      }
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}
