import modelUrl from "./vendor/baloes.onnx?url";
import wasmUrl from "./vendor/ort-wasm-simd-threaded.wasm?url";
import { env, InferenceSession } from "./vendor/ort.wasm.bundle.min.mjs";
import { cutOut } from "./cutout";
import { detect } from "./detect";
import { readingOrder } from "./readingOrder";
import type { FindReply, FindRequest } from "./types";

env.wasm.wasmPaths = { wasm: new URL(wasmUrl, import.meta.url).href };
env.wasm.numThreads = 1;

let session: Promise<InferenceSession> | undefined;
async function load() {
  const response = await fetch(new URL(modelUrl, import.meta.url));
  const model = new Uint8Array(await response.arrayBuffer());
  return InferenceSession.create(model, { executionProviders: ["wasm"] });
}

const reply = (message: FindReply, transfer: Transferable[] = []) => self.postMessage(message, { transfer });

self.onmessage = async ({ data: { id, page, rtl, boxes } }: MessageEvent<FindRequest>) => {
  try {
    if (!boxes) session ??= load();
    const ordered = boxes ?? readingOrder(page, await detect(page, await session!), rtl);
    const balloons = ordered.map((box) => cutOut(page, box));
    reply({ id, balloons }, balloons.map(({ picture }) => picture));
  } catch (error) {
    session = undefined;
    reply({ id, error: String(error) });
  } finally {
    page.close();
  }
};
