import { getBookFile } from "../services/booksService";
import { getLocalBookFile } from "../services/localBooksService";
import type { ShelfEntry } from "./shelfData";

/** O arquivo da obra, do computador ou da nuvem. */
export async function readEntryFile(
  entry: ShelfEntry,
  onProgress: (stage: string, percent: number | null) => void,
): Promise<Blob> {
  if (entry.device?.available) {
    onProgress("Abrindo o arquivo", null);
    return getLocalBookFile(entry.device.id);
  }
  if (entry.cloud) {
    onProgress("Baixando a obra", 0);
    return getBookFile(entry.cloud.file_path, entry.cloud.file_size, ({ percent }) => onProgress("Baixando a obra", percent));
  }
  throw new Error("O arquivo desta obra não está mais no local onde foi adicionado.");
}
