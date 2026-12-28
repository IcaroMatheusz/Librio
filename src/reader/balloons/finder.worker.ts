import modelUrl from "./vendor/baloes.onnx?url";
import wasmUrl from "./vendor/ort-wasm-simd-threaded.wasm?url";
import { env, InferenceSession } from "./vendor/ort.wasm.bundle.min.mjs";
import { cutOut } from "./cutout";
import { detect } from "./detect";
import { ANALYSIS_WIDTH, findPanels } from "./panels";
import { readingOrder } from "./readingOrder";
import type { Balloon, FindReply, FindRequest } from "./types";

env.wasm.wasmPaths = { wasm: new URL(wasmUrl, import.meta.url).href };
env.wasm.numThreads = 1;

let session: Promise<InferenceSession> | undefined;
async function load() {
  const response = await fetch(new URL(modelUrl, import.meta.url));
  const model = new Uint8Array(await response.arrayBuffer());
  return InferenceSession.create(model, { executionProviders: ["wasm"] });
}

const reply = (message: FindReply, transfer: Transferable[] = []) => self.postMessage(message, { transfer });
const pictures = (balloons: Balloon[]) => balloons.flatMap(({ picture, halo }) => (halo ? [picture, halo.picture] : [picture]));

/** Uma cópia pequena basta para achar as calhas entre os quadros. */
function panelsOf(page: ImageBitmap, rtl: boolean) {
  const width = Math.min(ANALYSIS_WIDTH, page.width);
  const height = Math.max(8, Math.round((page.height * width) / page.width));
  const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true })!;
  context.drawImage(page, 0, 0, width, height);
  return findPanels(context.getImageData(0, 0, width, height), rtl);
}

self.onmessage = async ({ data: { id, page, rtl, boxes, panels } }: MessageEvent<FindRequest>) => {
  try {
    if (panels) {
      const found = panelsOf(page, rtl).map((box) => cutOut(page, box, false));
      reply({ id, balloons: found }, pictures(found));
      return;
    }
    if (!boxes) session ??= load();
    const ordered = boxes ?? readingOrder(page, await detect(page, await session!), rtl);
    const balloons = ordered.map((box) => cutOut(page, box));
    reply({ id, balloons }, pictures(balloons));
  } catch (error) {
    session = undefined;
    reply({ id, error: String(error) });
  } finally {
    page.close();
  }
};
