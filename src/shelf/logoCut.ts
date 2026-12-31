interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Apaga o fundo a partir das bordas do recorte, enquanto a cor continuar
 * parecida com a da borda mais próxima. `tolerance` vai de 0 a 100. Letras com
 * a mesma cor do fundo ficam, desde que tenham contorno. Volta a área que sobrou.
 */
export function cutBackground({ width, height, data }: Pixels, tolerance: number) {
  const limit = (tolerance / 100) * 300;
  // Cada ponto apagado lembra a cor da borda de onde o fundo veio.
  const origin = new Int32Array(width * height).fill(-1);
  const queue = new Int32Array(width * height);
  let end = 0;
  const visit = (at: number, from: number) => {
    if (origin[at] >= 0) return;
    const a = at * 4;
    const b = from * 4;
    const distance = Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]);
    if (distance > limit) return;
    origin[at] = from;
    queue[end++] = at;
  };
  if (limit > 0) {
    for (let x = 0; x < width; x++) {
      visit(x, x);
      visit((height - 1) * width + x, (height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
      visit(y * width, y * width);
      visit(y * width + width - 1, y * width + width - 1);
    }
    for (let start = 0; start < end; start++) {
      const at = queue[start];
      const x = at % width;
      if (x > 0) visit(at - 1, origin[at]);
      if (x < width - 1) visit(at + 1, origin[at]);
      if (at >= width) visit(at - width, origin[at]);
      if (at < width * (height - 1)) visit(at + width, origin[at]);
    }
    for (let start = 0; start < end; start++) data[queue[start] * 4 + 3] = 0;
  }
  let left = width, top = height, right = -1, bottom = -1;
  for (let at = 0; at < width * height; at++) {
    if (data[at * 4 + 3] === 0) continue;
    const x = at % width;
    const y = (at - x) / width;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return right < 0 ? undefined : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
