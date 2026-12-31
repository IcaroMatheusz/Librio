import { cutBackground } from '../../src/shelf/logoCut';

type Edge = 'x' | 'y' | 'width' | 'height';
/** In percent of the cover. */
type Area = Record<Edge, number>;

const MAX_WIDTH = 1000;
const host = window as unknown as {
  ReactNativeWebView: { postMessage: (message: string) => void };
  LibrioLogo: { open: (address: string) => void; save: () => void };
};
const post = (message: object) => host.ReactNativeWebView.postMessage(JSON.stringify(message));
const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cover = find<HTMLCanvasElement>('cover');
const stage = find('stage');
const mark = find('mark');
const preview = find<HTMLCanvasElement>('preview');
const amount = find<HTMLInputElement>('amount');
const edges: Edge[] = ['x', 'y', 'width', 'height'];

let picture: ImageBitmap | undefined;
let area: Area = { x: 5, y: 3, width: 90, height: 25 };
let timer = 0;
let empty = false;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** fetch() refuses file: addresses; XMLHttpRequest reads them when the WebView allows it. */
function read(address: string) {
  return new Promise<Blob>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('GET', address);
    request.responseType = 'blob';
    request.onload = () => request.response ? resolve(request.response) : reject(new Error('Capa indisponível'));
    request.onerror = () => reject(new Error('Capa indisponível'));
    request.send();
  });
}

function cut() {
  if (!picture) return;
  const width = Math.max(1, Math.round(area.width / 100 * picture.width));
  const height = Math.max(1, Math.round(area.height / 100 * picture.height));
  const scale = Math.min(1, MAX_WIDTH / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, area.x / 100 * picture.width, area.y / 100 * picture.height, width, height, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = 0;
  const box = cutBackground(pixels, Number(amount.value));
  empty = !box;
  preview.width = box?.width ?? 1;
  preview.height = box?.height ?? 1;
  if (box) preview.getContext('2d')!.putImageData(pixels, -box.x, -box.y);
  find('empty').hidden = !empty;
  post({ type: 'state', empty });
}

function show() {
  mark.style.cssText = `left:${area.x}%;top:${area.y}%;width:${area.width}%;height:${area.height}%`;
  find('amount-text').textContent = Number(amount.value) ? `Tirar o fundo: ${amount.value}%` : 'Tirar o fundo: não';
  for (const edge of edges) find<HTMLInputElement>(edge).value = String(Math.round(area[edge]));
  // Waits for the drag to settle: the cut goes through every point of the area.
  clearTimeout(timer);
  timer = window.setTimeout(cut, 120);
}

function setArea(next: Area) {
  const x = clamp(next.x, 0, 95);
  const y = clamp(next.y, 0, 97);
  area = { x, y, width: clamp(next.width, 5, 100 - x), height: clamp(next.height, 3, 100 - y) };
  show();
}

let start: { x: number; y: number } | undefined;
function point(event: PointerEvent) {
  const box = stage.getBoundingClientRect();
  return { x: clamp((event.clientX - box.left) / box.width * 100, 0, 100), y: clamp((event.clientY - box.top) / box.height * 100, 0, 100) };
}
stage.addEventListener('pointerdown', (event) => {
  stage.setPointerCapture(event.pointerId);
  start = point(event);
});
stage.addEventListener('pointermove', (event) => {
  if (!start) return;
  const to = point(event);
  if (Math.abs(to.x - start.x) < 2 && Math.abs(to.y - start.y) < 2) return;
  setArea({ x: Math.min(start.x, to.x), y: Math.min(start.y, to.y), width: Math.abs(to.x - start.x), height: Math.abs(to.y - start.y) });
});
for (const name of ['pointerup', 'pointercancel'] as const) stage.addEventListener(name, () => { start = undefined; });
amount.addEventListener('input', show);
for (const edge of edges) {
  find<HTMLInputElement>(edge).addEventListener('input', (event) => setArea({ ...area, [edge]: Number((event.target as HTMLInputElement).value) }));
}

host.LibrioLogo = {
  open(address) {
    void (async () => {
      picture = await createImageBitmap(await read(address));
      // The cover on screen is only a guide; the cut always comes from the full picture.
      const scale = Math.min(1, 900 / Math.max(picture.width, picture.height));
      cover.width = Math.round(picture.width * scale);
      cover.height = Math.round(picture.height * scale);
      cover.getContext('2d')!.drawImage(picture, 0, 0, cover.width, cover.height);
      find('tool').hidden = false;
      show();
    })().catch((error) => post({ type: 'error', message: error instanceof Error ? error.message : 'Capa indisponível' }));
  },
  save() {
    if (!picture) return;
    clearTimeout(timer);
    cut();
    if (!empty) post({ type: 'logo', width: preview.width, height: preview.height, data: preview.toDataURL('image/png').split(',')[1] });
  },
};
post({ type: 'ready' });
