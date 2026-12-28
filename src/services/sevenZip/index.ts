export interface SevenZipRequest {
  archive: Blob;
  pattern: RegExp;
  firstOnly: boolean;
}

export type SevenZipReply =
  | { kind: "file"; name: string; bytes: Uint8Array<ArrayBuffer>; total: number }
  | { kind: "done" }
  | { kind: "error"; message: string };

const SIGNATURE = [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c];

export async function hasSevenZipSignature(archive: Blob): Promise<boolean> {
  const start = new Uint8Array(await archive.slice(0, 6).arrayBuffer());
  return SIGNATURE.every((byte, index) => start[index] === byte);
}

/** Extrai as imagens de um 7-Zip fora da linha principal, na ordem em que estão guardadas. */
export function extractSevenZip(
  archive: Blob,
  pattern: RegExp,
  onFile: (name: string, bytes: Uint8Array<ArrayBuffer>, total: number) => void,
  firstOnly = false,
): Promise<void> {
  const worker = new Worker(new URL("./sevenZip.worker.ts", import.meta.url), { type: "module" });
  return new Promise<void>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<SevenZipReply>) => {
      if (data.kind === "file") onFile(data.name, data.bytes, data.total);
      else if (data.kind === "done") resolve();
      else reject(new Error(data.message));
    };
    worker.onerror = () => reject(new Error("Não foi possível abrir este arquivo 7-Zip."));
    worker.postMessage({ archive, pattern, firstOnly } satisfies SevenZipRequest);
  }).finally(() => worker.terminate());
}
