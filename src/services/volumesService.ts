import type { ShelfVolume } from "@shared/types";

import { getSupabaseClient } from "../lib/supabase";

export interface RemoteVolumeProgress {
  chapterNumber: number;
  percent: number;
  lastReadAt?: number;
}

/** Volumes criados na nuvem por versões anteriores, com os capítulos em ordem. */
export async function getVolumes(userId: string): Promise<ShelfVolume[]> {
  const client = await getSupabaseClient();
  const { data, error } = await client
    .from("book_volumes")
    .select("id, title, author, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Não foi possível carregar os volumes: ${error.message}`);

  const volumes: ShelfVolume[] = data.map((volume) => ({ ...volume, chapters: [] }));
  const byId = new Map(volumes.map((volume) => [volume.id, volume]));
  for (let offset = 0; offset < volumes.length; offset += 100) {
    const { data: chapters, error: chaptersError } = await client
      .from("volume_chapters")
      .select("volume_id, book_id, chapter_number, title")
      .in("volume_id", volumes.slice(offset, offset + 100).map(({ id }) => id))
      .order("chapter_number");
    if (chaptersError) {
      throw new Error(`Não foi possível carregar os capítulos: ${chaptersError.message}`);
    }
    for (const chapter of chapters) byId.get(chapter.volume_id)?.chapters.push(chapter);
  }
  return volumes;
}

export async function getVolumePositions(
  userId: string,
): Promise<Record<string, RemoteVolumeProgress>> {
  const client = await getSupabaseClient();
  const { data, error } = await client
    .from("volume_reading_progress")
    .select("volume_id, chapter_number, progress, last_read_at")
    .eq("user_id", userId);
  if (error) throw new Error(`Não foi possível carregar o progresso dos volumes: ${error.message}`);
  return Object.fromEntries(
    data.map((row) => {
      const at = Date.parse(row.last_read_at ?? "");
      return [
        row.volume_id,
        {
          chapterNumber: row.chapter_number,
          percent: row.progress,
          lastReadAt: Number.isFinite(at) ? at : undefined,
        },
      ];
    }),
  );
}

/** Apaga apenas o agrupamento. As obras e os arquivos continuam no acervo. */
export async function deleteVolume(userId: string, volumeId: string): Promise<void> {
  const client = await getSupabaseClient();
  const { data, error } = await client
    .from("book_volumes")
    .delete()
    .eq("id", volumeId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();
  if (error) {
    throw new Error("O volume continua na sua conta. Confira a conexão e tente novamente.");
  }
  if (data?.id !== volumeId) {
    throw new Error("O volume não está disponível para exclusão nesta conta.");
  }
}
