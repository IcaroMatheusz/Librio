export interface PageSize {
  width: number;
  height: number;
}

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** JPEG com EXIF 5–8 é exibido girado: largura e altura trocam de lugar. */
function exifSwapsAxes(view: DataView, start: number, end: number): boolean {
  if (start + 14 > end || view.getUint32(start) !== 0x45786966) return false;
  const tiff = start + 6;
  const little = view.getUint16(tiff) === 0x4949;
  const directory = tiff + view.getUint32(tiff + 4, little);
  if (directory + 2 > end) return false;
  const count = view.getUint16(directory, little);
  for (let index = 0; index < count; index += 1) {
    const field = directory + 2 + index * 12;
    if (field + 12 > end) return false;
    if (view.getUint16(field, little) === 0x0112) return view.getUint16(field + 8, little) >= 5;
  }
  return false;
}

function jpegSize(bytes: Uint8Array, view: DataView): PageSize | undefined {
  let offset = 2;
  let swapped = false;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return undefined;
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    const length = view.getUint16(offset + 2);
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      const height = view.getUint16(offset + 5);
      const width = view.getUint16(offset + 7);
      return swapped ? { width: height, height: width } : { width, height };
    }
    if (marker === 0xe1) {
      swapped ||= exifSwapsAxes(view, offset + 4, Math.min(bytes.length, offset + 2 + length));
    }
    offset += 2 + length;
  }
  return undefined;
}

function webpSize(bytes: Uint8Array, view: DataView): PageSize | undefined {
  const kind = ascii(bytes, 12, 4);
  if (kind === "VP8X") {
    const read = (at: number) => 1 + bytes[at] + bytes[at + 1] * 256 + bytes[at + 2] * 65536;
    return { width: read(24), height: read(27) };
  }
  if (kind === "VP8 ") {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  if (kind === "VP8L") {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return undefined;
}

/** Lê as dimensões só pelo cabeçalho, sem decodificar a imagem. */
export function readImageSize(bytes: Uint8Array): PageSize | undefined {
  if (bytes.length < 32) return undefined;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let size: PageSize | undefined;
  if (bytes[0] === 0xff && bytes[1] === 0xd8) size = jpegSize(bytes, view);
  else if (view.getUint32(0) === 0x89504e47) {
    size = { width: view.getUint32(16), height: view.getUint32(20) };
  } else if (ascii(bytes, 0, 3) === "GIF") {
    size = { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  } else if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    size = webpSize(bytes, view);
  }
  return size && size.width > 0 && size.height > 0 ? size : undefined;
}
