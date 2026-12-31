// Desenha os botões e as animações do instalador do Windows em build/installer/, uma pasta por
// ampliação de tela. Rode depois de mudar a marca:
//   node scripts/installer-art.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const root = new URL("../", import.meta.url);
const font = readFileSync(new URL("src/assets/fonts/figtree-latin.woff2", root)).toString("base64");
const mark = readFileSync(new URL("public/favicon.svg", root), "utf8").match(/<g transform[\s\S]*<\/g>/)[0];

/** Ampliações de tela com artes próprias, em %. O NSIS não redimensiona nada disso com qualidade. */
const SCALES = [100, 125, 150, 200];

/** Lombadas da estante: largura, altura, cor e cor das faixas. */
const BOOKS = [
  [20, 84, "#A685FF", "#171A27"],
  [13, 66, "#3A3357", "#A685FF"],
  [24, 98, "#5B4A94", "#FEE685"],
  [15, 74, "#FEE685", "#171A27"],
  [18, 90, "#3A3357", "#C4B4FF"],
  [12, 62, "#A685FF", "#171A27"],
  [22, 80, "#7C62C9", "#FEE685"],
];

/** Botões: largura, altura, texto e cores. As medidas se repetem em build/installer.nsh. */
const PRIMARY = ["#A685FF", "#1D1930"];
const QUIET = ["#2C3248", "#E4E8F0"];
const BUTTONS = {
  instalar: [136, 38, "Instalar", PRIMARY],
  abrir: [136, 38, "Abrir o Librio", PRIMARY],
  desinstalar: [136, 38, "Desinstalar", PRIMARY],
  concluir: [136, 38, "Concluir", PRIMARY],
  cancelar: [104, 38, "Cancelar", QUIET],
  fechar: [104, 38, "Fechar", QUIET],
  alterar: [84, 30, "Alterar", QUIET],
};

const button = ([width, height, label, [fill, ink]]) => `<rect width="100%" height="100%" fill="#171A27"/>
  <rect x="4" y="4" width="${width - 8}" height="${height - 8}" rx="8" fill="${fill}"/>
  <text x="${width / 2}" y="${height / 2 + 4.6}" text-anchor="middle" font-size="13.5" font-weight="700" fill="${ink}">${label}</text>`;

/** BMP de 24 bits, o único formato que o NSIS aceita: linhas de baixo para cima, em BGR. */
function bitmap(width, height, rgba) {
  const stride = Math.ceil((width * 3) / 4) * 4;
  const file = Buffer.alloc(54 + stride * height);
  file.write("BM");
  file.writeUInt32LE(file.length, 2);
  file.writeUInt32LE(54, 10);
  file.writeUInt32LE(40, 14);
  file.writeInt32LE(width, 18);
  file.writeInt32LE(height, 22);
  file.writeUInt16LE(1, 26);
  file.writeUInt16LE(24, 28);
  file.writeUInt32LE(stride * height, 34);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4;
      const to = 54 + (height - 1 - y) * stride + x * 3;
      file[to] = rgba[from + 2];
      file[to + 1] = rgba[from + 1];
      file[to + 2] = rgba[from];
    }
  }
  return file;
}

/** Cena do topo da janela: o maguinho lê enquanto os livros se ajeitam na estante. */
const SCENE = { width: 620, height: 210, frames: 80, fps: 20 };
const [hat, rightPage, leftPage] = mark.match(/M58 96[^"]*/)[0].split(/(?=M137|M119)/);
const glasses = [...mark.matchAll(/ d="(M(?:58 160|117)[^"]*)"/g)].map((match) => match[1]).join("");
const SCENE_SHELF = 192;

/** Vai de 0 a 1 e volta dentro do trecho [start, start + length] do ciclo. */
function pulse(time, start, length) {
  const at = (((time - start) % 1) + 1) % 1;
  return at < length ? Math.sin((at / length) * Math.PI) : 0;
}

function sceneBooks(time, from, books, order) {
  let x = from;
  return books.map(([width, height, color, band], index) => {
    const lift = pulse(time, order + index * 0.07, 0.16) * 12;
    const top = SCENE_SHELF - height - lift;
    const drawn = `<g transform="translate(${x} ${top})">
      <rect width="${width}" height="${height}" rx="1.5" fill="${color}"/>
      <rect y="8" width="${width}" height="2" fill="${band}"/>
      <rect y="13" width="${width}" height="2" fill="${band}"/></g>`;
    x += width + 2;
    return drawn;
  });
}

const SPARKS = [[212, 52, 0.05], [408, 46, 0.35], [232, 112, 0.6], [396, 116, 0.8], [424, 82, 0.15], [196, 86, 0.45]];
const LEFT_BOOKS = [...BOOKS, BOOKS[4], BOOKS[0]];
const RIGHT_BOOKS = [BOOKS[1], ...BOOKS.slice(2), BOOKS[1], BOOKS[2]];

function scene(time) {
  const turn = time * Math.PI * 2;
  const bob = Math.sin(turn * 2) * 3;
  // O olhar percorre a linha, volta, e pisca duas vezes por ciclo.
  const look = Math.sin(turn) * 9;
  const blink = 1 - 0.88 * Math.max(pulse(time, 0.3, 0.06), pulse(time, 0.78, 0.06));
  const tilt = Math.sin(turn) * 3 - pulse(time, 0.5, 0.14) * 7;
  const flap = 1 - pulse(time, 0.5, 0.14) * 0.45;
  const sparks = SPARKS.map(([x, y, start]) => {
    const size = pulse(time, start, 0.3) * 6;
    return `<path transform="translate(${x} ${y}) scale(${size})" fill="#FEE685" d="M0-1L.25-.25 1 0 .25 .25 0 1-.25 .25-1 0-.25-.25Z"/>`;
  });
  return `<rect width="620" height="210" fill="#171A27"/>
    ${sceneBooks(time, 22, LEFT_BOOKS, 0).join("")}
    ${sceneBooks(time, 430, RIGHT_BOOKS, 0.45).join("")}
    ${sparks.join("")}
    <g transform="translate(229 ${18 + bob}) scale(.63)">
      <path fill="#A685FF" transform="rotate(${tilt} 128 110)" d="${hat}"/>
      <path fill="#FEE685" fill-rule="evenodd" transform="translate(${look} 160) scale(1 ${blink}) translate(0 -160)" d="${glasses}"/>
      <path fill="#A685FF" transform="translate(128 0) scale(${flap} 1) translate(-128 0)" d="${rightPage}"/>
      <path fill="#A685FF" d="${leftPage}"/>
    </g>
    <rect y="${SCENE_SHELF}" width="620" height="4" fill="#A685FF"/>
    <rect y="${SCENE_SHELF + 4}" width="620" height="14" fill="#202435"/>`;
}

/** Preenchimento da barra de progresso: um brilho lilás e amarelo que corre para a direita. */
const LOADER = { width: 572, height: 12, frames: 40, fps: 25 };
const LOADER_STOPS = [["0", "#8E68F5"], [".3", "#A685FF"], [".44", "#D9CCFF"], [".5", "#FEE685"], [".56", "#D9CCFF"], [".7", "#A685FF"], ["1", "#8E68F5"]];

function loader(time) {
  const length = LOADER.width / 2;
  const x = time * length;
  return `<linearGradient id="glow" gradientUnits="userSpaceOnUse" spreadMethod="repeat" x1="${x}" x2="${x + length}" y1="0" y2="0">
      ${LOADER_STOPS.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join("")}
    </linearGradient><rect width="100%" height="100%" fill="url(#glow)"/>`;
}

/** Reduz todos os quadros às mesmas 256 cores, como o AVI de 8 bits pede. */
function indexColors(frames) {
  const counts = new Map();
  for (const rgba of frames) {
    for (let i = 0; i < rgba.length; i += 4) {
      const color = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
      counts.set(color, (counts.get(color) ?? 0) + 1);
    }
  }
  const palette = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 256).map(([color]) => color);
  const nearest = new Map();
  for (const color of counts.keys()) {
    let best = 0;
    let bestDistance = Infinity;
    palette.forEach((other, index) => {
      const distance = [16, 8, 0].reduce((sum, bits) => sum + (((color >> bits) & 255) - ((other >> bits) & 255)) ** 2, 0);
      if (distance < bestDistance) [best, bestDistance] = [index, distance];
    });
    nearest.set(color, best);
  }
  const indexed = frames.map((rgba) =>
    Uint8Array.from({ length: rgba.length / 4 }, (_, i) =>
      nearest.get((rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2])));
  return { palette, indexed };
}

/** Compressão RLE8 do Windows: pares de repetição e cor, com as linhas de baixo para cima. */
function rle8(pixels, width, height) {
  const out = [];
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = 0; x < width; ) {
      const color = pixels[y * width + x];
      let run = 1;
      while (run < 255 && x + run < width && pixels[y * width + x + run] === color) run += 1;
      out.push(run, color);
      x += run;
    }
    out.push(0, y === 0 ? 1 : 0);
  }
  return Buffer.from(out);
}

const uint32 = (...values) => {
  const data = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => data.writeUInt32LE(value, index * 4));
  return data;
};
const chunk = (id, data) => Buffer.concat([Buffer.from(id), uint32(data.length), data, Buffer.alloc(data.length % 2)]);
const list = (type, ...parts) => chunk("LIST", Buffer.concat([Buffer.from(type), ...parts]));

/** AVI que o controle de animação do Windows toca sozinho: um vídeo RLE8, sem som. */
function animation({ width, height, fps }, frames) {
  const { palette, indexed } = indexColors(frames);
  const encoded = indexed.map((pixels) => rle8(pixels, width, height));
  const largest = Math.max(...encoded.map((frame) => frame.length));
  const size = width * height;
  const colors = uint32(...palette, ...Array(256 - palette.length).fill(0));
  const format = Buffer.concat([uint32(40, width, height, (8 << 16) | 1, 1, size, 0, 0, 256, 0), colors]);
  const stream = Buffer.concat([Buffer.from("vidsmrle"), uint32(0, 0, 0, 1, fps, 0, frames.length, largest, 10000, 0, 0, (height << 16) | width)]);
  const main = uint32(1000000 / fps, largest * fps, 0, 0x10, frames.length, 0, 1, largest, width, height, 0, 0, 0, 0);
  let offset = 4;
  const index = encoded.map((frame) => {
    const entry = Buffer.concat([Buffer.from("00dc"), uint32(0x10, offset, frame.length)]);
    offset += 8 + frame.length + (frame.length % 2);
    return entry;
  });
  return chunk("RIFF", Buffer.concat([
    Buffer.from("AVI "),
    list("hdrl", chunk("avih", main), list("strl", chunk("strh", stream), chunk("strf", format))),
    list("movi", ...encoded.map((frame) => chunk("00dc", frame))),
    chunk("idx1", Buffer.concat(index)),
  ]));
}

const browser = await chromium.launch();

async function openPage(size, scale) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: scale });
  await page.setContent(`<style>
    @font-face { font-family: Figtree; font-weight: 300 900; src: url(data:font/woff2;base64,${font}) }
    body { margin: 0 } svg { display: block; font-family: Figtree }
  </style><svg width="${size.width}" height="${size.height}"></svg>`);
  return page;
}

async function draw(page, art) {
  await page.evaluate(async (content) => {
    document.querySelector("svg").innerHTML = content;
    await document.fonts.ready;
  }, art);
  const png = (await page.screenshot()).toString("base64");
  const image = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
    context.drawImage(image, 0, 0);
    const bytes = context.getImageData(0, 0, image.width, image.height).data;
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { width: image.width, height: image.height, data: btoa(text) };
  }, png);
  return { width: image.width, height: image.height, pixels: Buffer.from(image.data, "base64") };
}

async function drawScale(percent) {
  const scale = percent / 100;
  const folder = new URL(`build/installer/${percent}/`, root);
  mkdirSync(folder, { recursive: true });

  for (const [name, spec] of Object.entries(BUTTONS)) {
    const page = await openPage({ width: spec[0], height: spec[1] }, scale);
    const { width, height, pixels } = await draw(page, button(spec));
    writeFileSync(new URL(`${name}.bmp`, folder), bitmap(width, height, pixels));
    await page.close();
  }

  for (const [name, spec, art] of [["cena", SCENE, scene], ["barra", LOADER, loader]]) {
    const page = await openPage({ width: spec.width, height: spec.height }, scale);
    const frames = [];
    for (let frame = 0; frame < spec.frames; frame += 1) frames.push(await draw(page, art(frame / spec.frames)));
    const { width, height } = frames[0];
    const video = animation({ width, height, fps: spec.fps }, frames.map(({ pixels }) => pixels));
    writeFileSync(new URL(`${name}.avi`, folder), video);
    await page.close();
  }
}

await Promise.all(SCALES.map(drawScale));
await browser.close();
