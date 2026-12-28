import { decodeLzma, decodeLzma2 } from "./lzma";

const DAMAGED = "Este arquivo 7-Zip está danificado.";
const UNSUPPORTED = "Este arquivo 7-Zip usa uma compressão que o Librio não abre. Converta-o para CBZ e tente de novo.";
const MAX_HEADER = 64 * 1024 * 1024;
const MAX_FOLDER = 1.5 * 1024 * 1024 * 1024;

export interface SevenZipFile {
  name: string;
  size: number;
  /** Bloco comprimido em que o arquivo está e a posição dentro dele. */
  folder: number;
  offset: number;
  crc?: number;
}

interface Folder {
  method: string;
  properties: Uint8Array;
  start: number;
  packed: number;
  size: number;
  crc?: number;
}

interface Streams {
  folders: Folder[];
  /** Tamanho e soma de verificação de cada arquivo, por bloco. */
  parts: { size: number; crc?: number }[][];
}

class ByteReader {
  at = 0;
  private readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }
  byte(): number {
    if (this.at >= this.bytes.length) throw new Error(DAMAGED);
    return this.bytes[this.at++];
  }
  take(size: number): Uint8Array {
    if (this.at + size > this.bytes.length) throw new Error(DAMAGED);
    this.at += size;
    return this.bytes.subarray(this.at - size, this.at);
  }
  uint32(): number {
    const [a, b, c, d] = this.take(4);
    return (a | (b << 8) | (c << 16) | (d << 24)) >>> 0;
  }
  /** Os bits altos do primeiro byte dizem quantos bytes o número ocupa. */
  number(): number {
    const first = this.byte();
    let mask = 0x80;
    let value = 0;
    for (let i = 0; i < 8; i++) {
      if ((first & mask) === 0) {
        value += (first & (mask - 1)) * 2 ** (8 * i);
        break;
      }
      value += this.byte() * 2 ** (8 * i);
      mask >>= 1;
    }
    if (!Number.isSafeInteger(value)) throw new Error(DAMAGED);
    return value;
  }
  /** Quantidade de itens: cada um ocupa ao menos um bit do cabeçalho. */
  count(): number {
    const value = this.number();
    if (value > this.bytes.length * 8) throw new Error(DAMAGED);
    return value;
  }
  bits(count: number): boolean[] {
    const bytes = this.take(Math.ceil(count / 8));
    return Array.from({ length: count }, (_, i) => (bytes[i >> 3] & (0x80 >> (i & 7))) !== 0);
  }
  digests(count: number): (number | undefined)[] {
    const defined = this.byte() ? Array.from({ length: count }, () => true) : this.bits(count);
    return defined.map((known) => (known ? this.uint32() : undefined));
  }
  expect(id: number) {
    if (this.byte() !== id) throw new Error(DAMAGED);
  }
}

function readFolder(reader: ByteReader): { method: string; properties: Uint8Array } {
  const coders: { method: string; properties: Uint8Array }[] = [];
  const count = reader.count();
  if (count === 0 || count > 32) throw new Error(DAMAGED);
  for (let i = 0; i < count; i++) {
    const flags = reader.byte();
    const method = [...reader.take(flags & 0x0f)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    if (flags & 0x10 && (reader.number() !== 1 || reader.number() !== 1)) throw new Error(UNSUPPORTED);
    coders.push({ method, properties: flags & 0x20 ? reader.take(reader.number()) : new Uint8Array() });
  }
  if (coders.some(({ method }) => method === "06f10701")) {
    throw new Error("Este arquivo está protegido por senha. Extraia as páginas e crie um CBZ sem senha.");
  }
  if (coders.length > 1) throw new Error(UNSUPPORTED);
  return coders[0];
}

function readStreams(reader: ByteReader): Streams {
  const packs: number[] = [];
  let packStart = 32;
  let folders: Folder[] = [];
  let parts: Streams["parts"] | undefined;
  for (let id = reader.byte(); id !== 0; id = reader.byte()) {
    if (id === 0x06) {
      packStart += reader.number();
      const count = reader.count();
      for (let inner = reader.byte(); inner !== 0; inner = reader.byte()) {
        if (inner === 0x09) for (let i = 0; i < count; i++) packs.push(reader.number());
        else if (inner === 0x0a) reader.digests(count);
        else throw new Error(DAMAGED);
      }
    } else if (id === 0x07) {
      reader.expect(0x0b);
      const count = reader.count();
      if (reader.byte() !== 0) throw new Error(UNSUPPORTED);
      const coders = Array.from({ length: count }, () => readFolder(reader));
      reader.expect(0x0c);
      const sizes = coders.map(() => reader.number());
      let crcs: (number | undefined)[] = [];
      for (let inner = reader.byte(); inner !== 0; inner = reader.byte()) {
        if (inner !== 0x0a) throw new Error(DAMAGED);
        crcs = reader.digests(count);
      }
      if (packs.length !== count) throw new Error(DAMAGED);
      let start = packStart;
      folders = coders.map((coder, i) => {
        const folder = { ...coder, start, packed: packs[i], size: sizes[i], crc: crcs[i] };
        start += packs[i];
        return folder;
      });
    } else if (id === 0x08) {
      let counts = folders.map(() => 1);
      let inner = reader.byte();
      if (inner === 0x0d) {
        counts = folders.map(() => reader.count());
        inner = reader.byte();
      }
      const explicit = inner === 0x09;
      const list = folders.map((folder, i) => {
        let rest = folder.size;
        return Array.from({ length: counts[i] }, (_, position): { size: number; crc?: number } => {
          const last = position === counts[i] - 1;
          if (!last && !explicit) throw new Error(DAMAGED);
          const size = last ? rest : reader.number();
          rest -= size;
          if (rest < 0) throw new Error(DAMAGED);
          return { size };
        });
      });
      if (explicit) inner = reader.byte();
      const unknown = list.flatMap((files, i) => {
        if (files.length !== 1 || folders[i].crc === undefined) return files;
        files[0].crc = folders[i].crc;
        return [];
      });
      for (; inner !== 0; inner = reader.byte()) {
        if (inner !== 0x0a) throw new Error(DAMAGED);
        reader.digests(unknown.length).forEach((crc, i) => (unknown[i].crc = crc));
      }
      parts = list;
    } else throw new Error(DAMAGED);
  }
  return { folders, parts: parts ?? folders.map(({ size, crc }) => [{ size, crc }]) };
}

const table = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const slice = async (archive: Blob, start: number, size: number) => {
  if (start + size > archive.size) throw new Error(DAMAGED);
  return new Uint8Array(await archive.slice(start, start + size).arrayBuffer());
};

async function openFolder(archive: Blob, folder: Folder, limit: number) {
  if (folder.size > limit) {
    throw new Error("Este arquivo 7-Zip é grande demais para abrir. Converta-o para CBZ e tente de novo.");
  }
  const input = await slice(archive, folder.start, folder.packed);
  if (folder.method === "00") {
    if (input.length !== folder.size) throw new Error(DAMAGED);
    return { output: input, steps: [input.length].values() };
  }
  const output = new Uint8Array(folder.size);
  if (folder.method === "21") return { output, steps: decodeLzma2(input, output) };
  if (folder.method === "030101") return { output, steps: decodeLzma(input, output, folder.properties) };
  throw new Error(UNSUPPORTED);
}

export async function openSevenZip(archive: Blob) {
  const signature = new ByteReader(await slice(archive, 0, 32));
  signature.at = 12;
  const position = signature.uint32() + signature.uint32() * 2 ** 32;
  const length = signature.uint32() + signature.uint32() * 2 ** 32;
  if (length > MAX_HEADER) throw new Error(DAMAGED);
  let reader = new ByteReader(await slice(archive, 32 + position, length));
  let id = length > 0 ? reader.byte() : 0;
  while (id === 0x17) {
    const [folder] = readStreams(reader).folders;
    if (!folder) throw new Error(DAMAGED);
    const { output, steps } = await openFolder(archive, folder, MAX_HEADER);
    while (!steps.next().done);
    if (folder.crc !== undefined && crc32(output) !== folder.crc) throw new Error(DAMAGED);
    reader = new ByteReader(output);
    id = reader.byte();
  }
  if (id !== 0x01 && id !== 0) throw new Error(DAMAGED);

  let streams: Streams = { folders: [], parts: [] };
  const files: SevenZipFile[] = [];
  for (let section = id && reader.byte(); section !== 0; section = reader.byte()) {
    if (section === 0x04) streams = readStreams(reader);
    else if (section === 0x05) {
      const count = reader.count();
      let empty: boolean[] = [];
      let names: string[] = [];
      for (let property = reader.byte(); property !== 0; property = reader.byte()) {
        const data = reader.take(reader.number());
        if (property === 0x0e) empty = new ByteReader(data).bits(count);
        else if (property === 0x11) {
          if (data[0] !== 0) throw new Error(UNSUPPORTED);
          names = new TextDecoder("utf-16le").decode(data.subarray(1)).split("\0");
        }
      }
      const stored = streams.parts.flatMap((parts, folder) => {
        let offset = 0;
        return parts.map((part) => {
          offset += part.size;
          return { ...part, folder, offset: offset - part.size };
        });
      });
      let next = 0;
      for (let i = 0; i < count; i++) {
        // Pastas e arquivos vazios não têm conteúdo guardado.
        if (empty[i]) continue;
        const part = stored[next++];
        if (!part || !names[i]) throw new Error(DAMAGED);
        files.push({ ...part, name: names[i] });
      }
    } else throw new Error(UNSUPPORTED);
  }

  return {
    files,
    /** Entrega os arquivos escolhidos na ordem em que estão guardados. */
    async *extract(wanted: readonly SevenZipFile[]): AsyncGenerator<{ file: SevenZipFile; bytes: Uint8Array<ArrayBuffer> }> {
      for (const [index, folder] of streams.folders.entries()) {
        const pending = wanted.filter((file) => file.folder === index).sort((a, b) => a.offset - b.offset);
        if (pending.length === 0) continue;
        const { output, steps } = await openFolder(archive, folder, MAX_FOLDER);
        let ready = 0;
        for (const file of pending) {
          while (ready < file.offset + file.size) {
            const step = steps.next();
            if (step.done) throw new Error(DAMAGED);
            ready = step.value;
          }
          const bytes = output.slice(file.offset, file.offset + file.size);
          if (file.crc !== undefined && crc32(bytes) !== file.crc) throw new Error(DAMAGED);
          yield { file, bytes };
        }
      }
    },
  };
}
