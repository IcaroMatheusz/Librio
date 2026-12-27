import { getSupabaseClient } from "../lib/supabase";

export interface RemoteProgress {
  percent: number;
  lastReadAt?: number;
}

type Positions = Record<string, RemoteProgress>;

const timestamp = (value: string | null) => {
  const at = Date.parse(value ?? "");
  return Number.isFinite(at) ? at : undefined;
};

/** A sessão salva identifica o leitor; o RLS continua decidindo o acesso. */
async function requireUser(expectedUser: string) {
  const client = await getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error || data.session?.user.id !== expectedUser) {
    throw new Error("Sua sessão expirou. Entre novamente para sincronizar a leitura.");
  }
  return client;
}

export async function getBookPositions(userId: string): Promise<Positions> {
  const client = await requireUser(userId);
  const positions: Positions = {};
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client
      .from("reading_progress")
      .select("book_id, progress, last_read_at")
      .eq("user_id", userId)
      .order("book_id")
      .range(offset, offset + 499);
    if (error) throw new Error(`Não foi possível carregar o progresso: ${error.message}`);
    for (const row of data) {
      positions[row.book_id] = { percent: row.progress, lastReadAt: timestamp(row.last_read_at) };
    }
    if (data.length < 500) return positions;
  }
}

export async function getLocalPositions(userId: string): Promise<Positions> {
  const client = await requireUser(userId);
  const positions: Positions = {};
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client
      .from("local_reading_progress")
      .select("local_book_id, progress, last_read_at")
      .eq("user_id", userId)
      .order("local_book_id")
      .range(offset, offset + 499);
    if (error) throw new Error(`Não foi possível carregar o progresso local: ${error.message}`);
    for (const row of data) {
      positions[row.local_book_id] = { percent: row.progress, lastReadAt: timestamp(row.last_read_at) };
    }
    if (data.length < 500) return positions;
  }
}

const boundProgress = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

export async function saveBookProgress(
  userId: string,
  bookId: string,
  progress: number,
  readAt: number,
): Promise<void> {
  const client = await requireUser(userId);
  const { error } = await client.from("reading_progress").upsert(
    {
      book_id: bookId,
      user_id: userId,
      progress: boundProgress(progress),
      last_read_at: new Date(readAt).toISOString(),
    },
    { onConflict: "book_id" },
  );
  if (error) throw new Error(`Não foi possível salvar o progresso da leitura: ${error.message}`);
}

export async function saveLocalBookProgress(
  userId: string,
  localBookId: string,
  progress: number,
  readAt: number,
): Promise<void> {
  const client = await requireUser(userId);
  const { error } = await client.from("local_reading_progress").upsert(
    {
      user_id: userId,
      local_book_id: localBookId,
      progress: boundProgress(progress),
      last_read_at: new Date(readAt).toISOString(),
    },
    { onConflict: "user_id,local_book_id" },
  );
  if (error) throw new Error(`Não foi possível salvar o progresso local: ${error.message}`);
}
