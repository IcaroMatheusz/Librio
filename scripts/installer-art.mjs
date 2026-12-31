// Desenha os botões e as animações do instalador do Windows em build/installer/, uma pasta por
// ampliação de tela. Rode depois de mudar a marca:
//   node scripts/installer-art.mjs
// Leva uns minutos. Com as ampliações como argumento (100, 125, 150, 200), desenha só essas.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const root = new URL("../", import.meta.url);
const font = readFileSync(new URL("src/assets/fonts/figtree-latin.woff2", root)).toString("base64");
const mark = readFileSync(new URL("public/favicon.svg", root), "utf8").match(/<g transform[\s\S]*<\/g>/)[0];

/** Ampliações de tela com artes próprias, em %. O NSIS não redimensiona nada disso com qualidade. */
const SCALES = [100, 125, 150, 200];
/** Quanto a janela cresce além das medidas do desenho. O mesmo valor está em build/installer.nsh. */
const ZOOM = 1.28;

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

/** Cenas do topo da janela, uma por tela. Todas voltam ao ponto de partida no fim do ciclo. */
const SCENE = { width: 620, height: 210, frames: 72, fps: 18 };
const [hat, rightPage, leftPage] = mark.match(/M58 96[^"]*/)[0].split(/(?=M137|M119)/);
const glasses = [...mark.matchAll(/ d="(M(?:58 160|117)[^"]*)"/g)].map((match) => match[1]).join("");
const SCENE_SHELF = 192;

/** Vai de 0 a 1 e volta dentro do trecho [start, start + length] do ciclo. */
function pulse(time, start, length) {
  const at = (((time - start) % 1) + 1) % 1;
  return at < length ? Math.sin((at / length) * Math.PI) : 0;
}

/** Vai de 0 a 1 dentro do trecho, com início e fim suaves, e fica em 0 fora dele. */
function sweep(time, start, length) {
  const at = (((time - start) % 1) + 1) % 1;
  return at < length ? (1 - Math.cos((at / length) * Math.PI)) / 2 : 0;
}

const book = ([width, height, color, band]) => `<rect width="${width}" height="${height}" rx="1.5" fill="${color}"/>
  <rect y="8" width="${width}" height="2" fill="${band}"/><rect y="13" width="${width}" height="2" fill="${band}"/>`;

const LEFT_BOOKS = [...BOOKS, BOOKS[4], BOOKS[0]];
const RIGHT_BOOKS = [BOOKS[1], ...BOOKS.slice(2), BOOKS[1], BOOKS[2]];

/** As duas fileiras de livros. `lift` diz quanto cada um sobe, pela posição dele na estante. */
function shelf(lift) {
  const row = (from, books, first) => {
    let x = from;
    return books.map((spec, index) => {
      const drawn = `<g transform="translate(${x} ${SCENE_SHELF - spec[1] - lift(first + index)})">${book(spec)}</g>`;
      x += spec[0] + 2;
      return drawn;
    }).join("");
  };
  return row(22, LEFT_BOOKS, 0) + row(430, RIGHT_BOOKS, LEFT_BOOKS.length);
}

const star = (x, y, size, turn = 0, color = "#FEE685") =>
  `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" fill="${color}" d="M0-1L.25-.25 1 0 .25 .25 0 1-.25 .25-1 0-.25-.25Z"/>`;

/** O maguinho. Tudo é opcional: sem nada, ele é a marca parada. */
function wizard({ x = 0, y = 0, lean = 0, squash = 0, hatY = 0, hatTurn = 0, hatSpin = 0, look = 0, lookY = 0, blink = 0, page = 0 }) {
  // A folha virada gira em torno da lombada, da direita para a esquerda.
  const sheet = Math.cos(page * Math.PI);
  return `<g transform="translate(${310 + x} ${178 + y}) scale(.56) rotate(${lean}) scale(${1 + squash * 0.6} ${1 - squash}) translate(-128 -254)">
    <path fill="#A685FF" d="${leftPage}${rightPage}"/>
    ${page > 0 ? `<path fill="#D9CCFF" transform="translate(128 ${-Math.sin(page * Math.PI) * 16}) scale(${sheet} 1) translate(-128 0)" d="${rightPage}"/>` : ""}
    <path fill="#FEE685" fill-rule="evenodd" transform="translate(${look} ${160 + lookY}) scale(1 ${1 - blink * 0.88}) translate(0 -160)" d="${glasses}"/>
    <path fill="#A685FF" transform="translate(0 ${hatY}) rotate(${hatTurn} 128 100) translate(128 0) scale(${Math.cos(hatSpin * Math.PI * 2)} 1) translate(-128 0)" d="${hat}"/>
  </g>`;
}

const stage = (content) => `<rect width="620" height="210" fill="#171A27"/>${content}
  <rect y="${SCENE_SHELF}" width="620" height="4" fill="#A685FF"/>
  <rect y="${SCENE_SHELF + 4}" width="620" height="14" fill="#202435"/>`;

const wave = (time, cycles = 1, offset = 0) => Math.sin((time * cycles + offset) * Math.PI * 2);
const SPARKS = [[212, 52, 0.05], [408, 46, 0.35], [226, 118, 0.6], [402, 120, 0.8], [424, 82, 0.15], [196, 86, 0.45]];
const twinkle = (time) => SPARKS.map(([x, y, start]) => star(x, y, pulse(time, start, 0.3) * 7, time * 90)).join("");

/** Início: cumprimenta tirando o chapéu, depois lê e vira a página. */
function greeting(time) {
  const bow = pulse(time, 0.08, 0.26);
  return stage(shelf((index) => pulse(time, 0.42 + index * 0.03, 0.12) * 12) + twinkle(time) + wizard({
    y: wave(time, 2) * 2.5,
    lean: bow * 7,
    hatY: -bow * 34,
    hatTurn: bow * 24 + wave(time) * 2,
    look: time < 0.4 ? 0 : -wave((time - 0.4) / 0.6, 2) * 10,
    lookY: pulse(time, 0.42, 0.55) * 5,
    blink: Math.max(pulse(time, 0.16, 0.1), pulse(time, 0.58, 0.05), pulse(time, 0.93, 0.05)),
    page: sweep(time, 0.68, 0.16),
  }));
}

/** Progresso: rege com a varinha os livros que voam de um lado a outro da estante. */
function magic(time) {
  const flying = [BOOKS[3], BOOKS[2], BOOKS[0]].map((spec, index) => {
    const at = (time + index / 3) % 1;
    const x = -50 + at * 720;
    const y = 74 - Math.sin(at * Math.PI) * 34 + wave(at, 2) * 9;
    const trail = [1, 2, 3, 4].map((step) =>
      star(x - step * 17, y + wave(at, 3, step * 0.21) * 9, 6.5 - step * 1.2, step * 40 + time * 360, step % 2 ? "#FEE685" : "#C4B4FF")).join("");
    return `${trail}<g transform="translate(${x} ${y}) rotate(${at * 360 + 20}) scale(.62) translate(${-spec[0] / 2} ${-spec[1] / 2})">${book(spec)}</g>`;
  }).join("");
  const swing = wave(time, 3);
  const wand = `<g transform="translate(${396 + wave(time, 3, 0.25) * 5} ${146 + wave(time, 2) * 4}) rotate(${26 + swing * 24})">
    <rect x="-2.5" y="-46" width="5" height="52" rx="2.5" fill="#C4B4FF"/>${star(0, -50, 11 + wave(time, 6) * 2.5, time * 360)}</g>`;
  return stage(shelf((index) => pulse(time, index * 0.055, 0.16) * 16) + flying + wizard({
    x: wave(time) * 9,
    y: wave(time, 3) * 5,
    lean: wave(time, 1, 0.25) * 6,
    hatY: -Math.abs(wave(time, 1.5)) * 7,
    hatTurn: -wave(time, 3, 0.1) * 6,
    look: wave(time, 3, 0.25) * 11,
    lookY: -5,
    blink: pulse(time, 0.47, 0.05),
    page: sweep(time, 0.12, 0.18) || sweep(time, 0.45, 0.18) || sweep(time, 0.78, 0.18),
  }) + wand);
}

const CONFETTI = Array.from({ length: 34 }, (_, index) => ({
  x: (index * 97 + 31) % 620,
  start: (index * 0.381) % 1,
  drift: ((index * 53) % 30) - 15,
  color: ["#FEE685", "#A685FF", "#D9CCFF", "#7C62C9"][index % 4],
}));

/** Fim: pula de alegria, e no segundo pulo o chapéu dá uma volta no ar. */
function party(time) {
  const jumps = [[0.08, 0.2, 20], [0.42, 0.32, 20], [0.82, 0.13, 12]];
  const height = Math.max(...jumps.map(([start, length, top]) => pulse(time, start, length) * top));
  // Encolhe antes de cada pulo e ao cair.
  const squash = Math.max(...jumps.flatMap(([start, length]) => [pulse(time, start - 0.06, 0.06), pulse(time, start + length, 0.05)])) * 0.13;
  const confetti = CONFETTI.map(({ x, start, drift, color }) => {
    const at = (time + start) % 1;
    return `<rect x="-3" y="-2" width="6" height="4" fill="${color}" transform="translate(${x + wave(at, 2) * drift} ${at * 200 - 8}) rotate(${at * 720 + start * 360})"/>`;
  }).join("");
  return stage(confetti + shelf((index) => (pulse(time, index * 0.03, 0.12) + pulse(time, 0.5 + index * 0.03, 0.12)) * 18) + twinkle(time) + wizard({
    y: -height,
    squash: squash - height * 0.0015,
    lean: pulse(time, 0.08, 0.2) * -7 + pulse(time, 0.82, 0.13) * 7,
    hatY: -pulse(time, 0.46, 0.28) * 18,
    hatSpin: sweep(time, 0.46, 0.28),
    blink: Math.max(pulse(time, 0.1, 0.16), pulse(time, 0.84, 0.1)),
    page: sweep(time, 0.3, 0.12),
  }));
}

const SCENES = { inicio: greeting, magia: magic, festa: party };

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
  // Tabelas com todas as cores de 24 bits: são milhões de pixels, e um Map levaria minutos.
  const counts = new Uint32Array(1 << 24);
  const colors = frames.map((rgba) => {
    const packed = new Uint32Array(rgba.length / 4);
    for (let i = 0; i < packed.length; i += 1) {
      packed[i] = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
      counts[packed[i]] += 1;
    }
    return packed;
  });
  const used = [];
  counts.forEach((count, color) => count && used.push(color));
  used.sort((a, b) => counts[b] - counts[a]);
  const palette = used.slice(0, 256);
  const nearest = new Uint8Array(1 << 24);
  for (const color of used) {
    let bestDistance = Infinity;
    for (let index = 0; index < palette.length; index += 1) {
      const red = (color >> 16) - (palette[index] >> 16);
      const green = ((color >> 8) & 255) - ((palette[index] >> 8) & 255);
      const blue = (color & 255) - (palette[index] & 255);
      const distance = red * red + green * green + blue * blue;
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest[color] = index;
      }
    }
  }
  return { palette, indexed: colors.map((packed) => Uint8Array.from(packed, (color) => nearest[color])) };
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

/** Desenha um quadro sem texto direto num canvas, bem mais rápido que uma captura de tela. */
async function drawFrame(page, { width, height }, scale, art) {
  const image = await page.evaluate(async ({ source, width, height }) => {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    await image.decode();
    const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, width, height);
    const bytes = context.getImageData(0, 0, width, height).data;
    let text = "";
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return { width, height, data: btoa(text) };
  }, {
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">${art}</svg>`,
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  });
  return { width: image.width, height: image.height, pixels: Buffer.from(image.data, "base64") };
}

async function drawScale(percent) {
  const scale = (percent / 100) * ZOOM;
  const folder = new URL(`build/installer/${percent}/`, root);
  mkdirSync(folder, { recursive: true });

  for (const [name, spec] of Object.entries(BUTTONS)) {
    const page = await openPage({ width: spec[0], height: spec[1] }, scale);
    const { width, height, pixels } = await draw(page, button(spec));
    writeFileSync(new URL(`${name}.bmp`, folder), bitmap(width, height, pixels));
    await page.close();
  }

  for (const [name, spec, art] of [...Object.entries(SCENES).map(([name, art]) => [name, SCENE, art]), ["barra", LOADER, loader]]) {
    const page = await openPage({ width: spec.width, height: spec.height }, scale);
    const frames = [];
    for (let frame = 0; frame < spec.frames; frame += 1) frames.push(await drawFrame(page, spec, scale, art(frame / spec.frames)));
    const { width, height } = frames[0];
    const video = animation({ width, height, fps: spec.fps }, frames.map(({ pixels }) => pixels));
    writeFileSync(new URL(`${name}.avi`, folder), video);
    await page.close();
  }
}

const asked = process.argv.slice(2).map(Number);
for (const percent of asked.length ? asked : SCALES) await drawScale(percent);
await browser.close();
