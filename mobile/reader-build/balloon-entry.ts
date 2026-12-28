import { cutOut } from '../../src/reader/balloons/cutout';
import { detect } from '../../src/reader/balloons/detect';
import { ANALYSIS_WIDTH, findPanels } from '../../src/reader/balloons/panels';
import { readingOrder } from '../../src/reader/balloons/readingOrder';
import type { Box } from '../../src/reader/balloons/types';
import { env, InferenceSession } from '../../src/reader/balloons/vendor/ort.wasm.bundle.min.mjs';

type Files = { model: string; wasm: string };
type Request = { id: number; page: string; rtl: boolean; boxes?: Box[]; picture?: boolean; panels?: boolean };

// Above this the page costs memory without making an enlarged balloon sharper on a phone.
const PAGE_PIXELS = 7_000_000;
const PREVIEW_SIDE = 1600;

const host = window as unknown as {
  ReactNativeWebView: { postMessage: (message: string) => void };
  LibrioBalloons: { load: (files: Files) => void; find: (request: Request) => void };
};
const post = (message: object) => host.ReactNativeWebView.postMessage(JSON.stringify(message));

/** fetch() refuses file: addresses; XMLHttpRequest reads them when the WebView allows it. */
function read(address: string, type: 'arraybuffer'): Promise<ArrayBuffer>;
function read(address: string, type: 'blob'): Promise<Blob>;
function read(address: string, type: XMLHttpRequestResponseType) {
  return new Promise<ArrayBuffer | Blob>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('GET', address);
    request.responseType = type;
    request.onload = () => request.response && (request.status === 0 || request.status === 200)
      ? resolve(request.response) : reject(new Error('Arquivo indisponível'));
    request.onerror = () => reject(new Error('Arquivo indisponível'));
    request.send();
  });
}

let files: Files | undefined;
let session: Promise<InferenceSession> | undefined;
async function load({ model, wasm }: Files) {
  env.wasm.numThreads = 1;
  env.wasm.wasmBinary = await read(wasm, 'arraybuffer');
  return InferenceSession.create(new Uint8Array(await read(model, 'arraybuffer')), { executionProviders: ['wasm'] });
}

async function openPage(address: string) {
  const picture = await createImageBitmap(await read(address, 'blob'));
  const scale = Math.sqrt(PAGE_PIXELS / (picture.width * picture.height));
  if (scale >= 1) return picture;
  const page = await createImageBitmap(picture, { resizeWidth: Math.round(picture.width * scale), resizeQuality: 'high' });
  picture.close();
  return page;
}

function encode(picture: ImageBitmap, type: string, quality: number, side = Infinity) {
  const scale = Math.min(1, side / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const encoded = canvas.toDataURL(type, quality);
  canvas.width = 0;
  return encoded;
}

/** A small copy is enough to find the gutters between panels. */
function panelsOf(page: ImageBitmap, rtl: boolean) {
  const width = Math.min(ANALYSIS_WIDTH, page.width);
  const height = Math.max(8, Math.round(page.height * width / page.width));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.drawImage(page, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  canvas.width = 0;
  return findPanels(pixels, rtl);
}

async function find({ id, page: address, rtl, boxes, picture, panels }: Request) {
  let page: ImageBitmap | undefined;
  try {
    page = await openPage(address);
    const aspectRatio = page.width / page.height;
    if (picture) {
      post({ type: 'found', id, aspectRatio, picture: encode(page, 'image/jpeg', 0.85, PREVIEW_SIDE) });
      return;
    }
    if (panels) {
      const cuts = panelsOf(page, rtl).map((box) => {
        const panel = cutOut(page!, box, false);
        const cut = { ...panel, picture: encode(panel.picture, 'image/webp', 0.9) };
        panel.picture.close();
        return cut;
      });
      post({ type: 'found', id, aspectRatio, balloons: cuts });
      return;
    }
    if (!boxes && !session) {
      session = load(files!);
      session.catch(() => { session = undefined; });
    }
    const ordered = boxes ?? readingOrder(page, await detect(page, await session!), rtl);
    const balloons = ordered.map((box) => {
      const balloon = cutOut(page!, box);
      const { halo } = balloon;
      const cut = { ...balloon, picture: encode(balloon.picture, 'image/webp', 0.92),
        // The band is blurred already, so a lighter copy of it looks the same.
        halo: halo && { ...halo, picture: encode(halo.picture, 'image/webp', 0.8, 480) } };
      balloon.picture.close();
      halo?.picture.close();
      return cut;
    });
    post({ type: 'found', id, aspectRatio, balloons });
  } catch (error) {
    post({ type: 'found', id, error: String(error) });
  } finally {
    page?.close();
  }
}

host.LibrioBalloons = {
  load(next) { files = next; },
  find(request) { void find(request); },
};
post({ type: 'ready' });
