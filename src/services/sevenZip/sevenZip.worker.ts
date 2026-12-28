import { openSevenZip } from "./archive";
import type { SevenZipReply, SevenZipRequest } from "./index";

const reply = (message: SevenZipReply, transfer: Transferable[] = []) => self.postMessage(message, { transfer });

self.onmessage = async ({ data: { archive, pattern, firstOnly } }: MessageEvent<SevenZipRequest>) => {
  try {
    const { files, extract } = await openSevenZip(archive);
    const images = files
      .filter(({ name }) => pattern.test(name) && !name.startsWith("__MACOSX/"))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    const wanted = firstOnly ? images.slice(0, 1) : images;
    for await (const { file, bytes } of extract(wanted)) {
      reply({ kind: "file", name: file.name, bytes, total: wanted.length }, [bytes.buffer]);
    }
    reply({ kind: "done" });
  } catch (error) {
    reply({ kind: "error", message: error instanceof Error ? error.message : String(error) });
  }
};
