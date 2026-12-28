import { Tensor, type InferenceSession } from "./vendor/ort.wasm.bundle.min.mjs";
import type { Box } from "./types";

const INPUT = 640;
const MIN_CONFIDENCE = 0.4;
const BALLOON = 0;

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** Procura os balões da página. O modelo roda igual no computador e no celular. */
export async function detect(page: ImageBitmap, session: InferenceSession): Promise<Box[]> {
  const context = new OffscreenCanvas(INPUT, INPUT).getContext("2d", { willReadFrequently: true })!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, INPUT, INPUT);
  context.imageSmoothingQuality = "high";
  context.drawImage(page, 0, 0, INPUT, INPUT);
  const { data } = context.getImageData(0, 0, INPUT, INPUT);
  const size = INPUT * INPUT;
  const pixels = new Float32Array(3 * size);
  for (let k = 0; k < size; k++) {
    for (let c = 0; c < 3; c++) pixels[c * size + k] = data[k * 4 + c] / 255;
  }
  const { labels, boxes, scores } = await session.run({
    images: new Tensor("float32", pixels, [1, 3, INPUT, INPUT]),
    orig_target_sizes: new Tensor("int64", BigInt64Array.from([BigInt(page.width), BigInt(page.height)]), [1, 2]),
  });
  const found: (Box & { score: number })[] = [];
  for (let i = 0; i < scores.data.length; i++) {
    const score = Number(scores.data[i]);
    if (score < MIN_CONFIDENCE || Number(labels.data[i]) !== BALLOON) continue;
    const [left, top, right, bottom] = [0, 1, 2, 3].map((side) =>
      Math.min(1, Math.max(0, Number(boxes.data[i * 4 + side]) / (side % 2 ? page.height : page.width))),
    );
    if (right > left && bottom > top) found.push({ score, x: left, y: top, width: right - left, height: bottom - top });
  }
  const kept: Box[] = [];
  for (const { x, y, width, height } of found.sort((a, b) => b.score - a.score)) {
    const box = { x, y, width, height };
    const area = box.width * box.height;
    const repeated = kept.some((other) => {
      const shared = overlap(box, other);
      const otherArea = other.width * other.height;
      return shared / (area + otherArea - shared) > 0.45 || shared / Math.min(area, otherArea) > 0.75;
    });
    if (!repeated) kept.push(box);
  }
  return kept;
}
