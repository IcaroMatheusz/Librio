import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { requireSupabase } from './supabase';
import { getReadingFormat, type Book } from './types';

export async function getBooks(userId?: string): Promise<Book[]> {
  const books: Book[] = [];
  for (let offset = 0;; offset += 250) {
    let query = requireSupabase().from('books').select('*');
    if (userId) query = query.eq('user_id', userId);
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').range(offset, offset + 249);
    if (error) throw error;
    books.push(...(data ?? []) as Book[]);
    if (!data || data.length < 250) return books;
  }
}

export async function pickAndUploadBook(userId?: string): Promise<Book | undefined> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return;
  const asset = result.assets[0];
  const extension = getReadingFormat(asset.name.split('.').pop());
  if (!extension) throw new Error('Formato não suportado.');
  return uploadBook(new File(asset.uri), { title: asset.name.replace(/\.[^.]+$/, ''), format: extension, mimeType: asset.mimeType, userId });
}

export async function uploadBook(file: File, options: { title: string; author?: string; format: string; mimeType?: string; userId?: string }) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user || (options.userId && options.userId !== user.id)) throw new Error('Sua sessão expirou. Entre novamente.');
  const bytes = file.size;
  if (!bytes) throw new Error('O arquivo está vazio ou indisponível.');
  const { data: storage, error: storageError } = await client.from('user_storage').select('used_bytes,max_bytes').eq('user_id', user.id).maybeSingle();
  if (storageError) throw storageError;
  const maxBytes = storage?.max_bytes ?? 104857600;
  const usedBytes = storage?.used_bytes ?? 0;
  if (usedBytes + bytes > maxBytes) throw new Error('Este arquivo ultrapassa o espaço disponível na sua biblioteca.');
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const path = `${user.id}/${id}.${options.format}`;
  const body = await file.arrayBuffer();
  const { error: uploadError } = await client.storage.from('books').upload(path, body, { contentType: options.mimeType ?? 'application/octet-stream', upsert: false });
  if (uploadError) throw uploadError;
  const book = { id, user_id: user.id, title: options.title, author: options.author ?? '', description: null,
    cover_url: null, file_path: path, file_type: options.format, file_size: body.byteLength };
  const { error } = await client.from('books').insert(book);
  if (error) {
    await client.storage.from('books').remove([path]);
    throw error;
  }
  const { error: quotaError } = await client.from('user_storage').update({ used_bytes: usedBytes + bytes }).eq('user_id', user.id);
  if (quotaError) {
    await client.from('books').delete().eq('id', id);
    await client.storage.from('books').remove([path]);
    throw quotaError;
  }
  return { ...book, created_at: new Date().toISOString() } satisfies Book;
}

export async function removeBook(book: Book) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sua sessão expirou.');
  const coverPath = book.cover_url && !book.cover_url.startsWith('http') ? book.cover_url : null;
  let coverSize = 0;
  let coverBucket = 'coverarts';
  if (coverPath) {
    let cover = await client.storage.from(coverBucket).download(coverPath);
    if (cover.error?.statusCode === '404') {
      coverBucket = 'books';
      cover = await client.storage.from(coverBucket).download(coverPath);
    }
    if (cover.data) coverSize = cover.data.size;
  }
  const { data: deleted, error } = await client.from('books').delete().eq('id', book.id).eq('user_id', user.id).select('id').single();
  if (error?.code === '23503' && error.message.includes('volume_chapters')) throw new Error('Esta obra faz parte de um volume. Exclua o volume antes de remover o arquivo.');
  if (error) throw error;
  if (!deleted) throw new Error('A obra não foi encontrada.');
  const { error: storageError } = await client.storage.from('books').remove([book.file_path]);
  if (storageError) throw new Error('A obra saiu da biblioteca, mas o arquivo não pôde ser removido: ' + storageError.message);
  if (coverPath) {
    const { error: coverError } = await client.storage.from(coverBucket).remove([coverPath]);
    if (coverError) throw new Error('A obra foi removida, mas a capa não pôde ser removida: ' + coverError.message);
  }
  const { data: storage, error: loadError } = await client.from('user_storage').select('used_bytes').eq('user_id', user.id).maybeSingle();
  if (loadError) throw loadError;
  const { error: quotaError } = await client.from('user_storage').update({ used_bytes: Math.max(0, (storage?.used_bytes ?? book.file_size + coverSize) - book.file_size - coverSize) }).eq('user_id', user.id);
  if (quotaError) throw new Error('A obra foi removida, mas não foi possível atualizar a cota: ' + quotaError.message);
}

export async function updateBook(bookId: string, title: string, author: string) {
  const cleanTitle = title.trim();
  if (!cleanTitle || cleanTitle.length > 200) throw new Error('Informe um tÃ­tulo com atÃ© 200 caracteres.');
  if (author.trim().length > 160) throw new Error('O autor deve ter atÃ© 160 caracteres.');
  const { error } = await requireSupabase().from('books').update({ title: cleanTitle, author: author.trim() }).eq('id', bookId);
  if (error) throw error;
}

export async function updateBookCover(book: Book) {
  const picked = await DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'image/webp'], copyToCacheDirectory: true });
  if (picked.canceled) return;
  const asset = picked.assets[0];
  const extension = asset.name.split('.').pop()?.toLowerCase() ?? 'jpg';
  if (!['jpg', 'jpeg', 'png', 'webp'].includes(extension)) throw new Error('Escolha uma capa JPG, PNG ou WEBP.');
  const size = asset.size ?? new File(asset.uri).size;
  if (size > 5 * 1024 * 1024) throw new Error('A capa deve ter no mÃ¡ximo 5 MB.');
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sua sessÃ£o expirou.');
  const { data: quota, error: quotaReadError } = await client.from('user_storage').select('used_bytes,max_bytes').eq('user_id', user.id).maybeSingle();
  if (quotaReadError) throw quotaReadError;
  const oldPath = book.cover_url && !book.cover_url.startsWith('http') ? book.cover_url : null;
  let oldBucket = 'coverarts';
  let oldSize = 0;
  if (oldPath) {
    let old = await client.storage.from(oldBucket).download(oldPath);
    if (old.error?.statusCode === '404') {
      oldBucket = 'books';
      old = await client.storage.from(oldBucket).download(oldPath);
    }
    if (!old.error) oldSize = old.data.size;
  }
  const usedBytes = quota?.used_bytes ?? 0;
  const maxBytes = quota?.max_bytes ?? 104857600;
  if (usedBytes - oldSize + size > maxBytes) throw new Error('NÃ£o hÃ¡ espaÃ§o suficiente para esta capa.');
  const path = `${user.id}/${book.id}-${Date.now()}.${extension}`;
  const { error: uploadError } = await client.storage.from('coverarts').upload(path, await new File(asset.uri).arrayBuffer(), { contentType: asset.mimeType ?? 'image/jpeg', upsert: false });
  if (uploadError) throw uploadError;
  const { error: updateError } = await client.from('books').update({ cover_url: path }).eq('id', book.id);
  if (updateError) { await client.storage.from('coverarts').remove([path]); throw updateError; }
  const { error: quotaError } = await client.from('user_storage').update({ used_bytes: usedBytes - oldSize + size }).eq('user_id', user.id);
  if (quotaError) {
    await client.from('books').update({ cover_url: book.cover_url }).eq('id', book.id);
    await client.storage.from('coverarts').remove([path]);
    throw quotaError;
  }
  if (oldPath) await client.storage.from(oldBucket).remove([oldPath]);
}

const signedCoverCache = new Map<string, { uri: string; expiresAt: number }>();
const coverRequests = new Map<string, Promise<string | null>>();

export async function getBookCoverUrl(book: Book): Promise<string | null> {
  if (!book.cover_url) return null;
  if (book.cover_url.startsWith('http')) return book.cover_url;
  const path = book.cover_url;
  const key = [book.user_id, book.id, path].join('\0');
  const saved = signedCoverCache.get(key);
  if (saved && saved.expiresAt > Date.now()) return saved.uri;
  const pending = coverRequests.get(key);
  if (pending) return pending;
  const request = (async () => {
    const client = requireSupabase();
    let { data, error } = await client.storage.from('coverarts').createSignedUrl(path, 3600);
    if (error) ({ data, error } = await client.storage.from('books').createSignedUrl(path, 3600));
    if (error || !data) return null;
    signedCoverCache.delete(key);
    signedCoverCache.set(key, { uri: data.signedUrl, expiresAt: Date.now() + 50 * 60 * 1000 });
    if (signedCoverCache.size > 250) signedCoverCache.delete(signedCoverCache.keys().next().value!);
    return data.signedUrl;
  })();
  coverRequests.set(key, request);
  try { return await request; }
  finally { coverRequests.delete(key); }
}

export async function saveBookProgress(bookId: string, progress: number, readAt = Date.now(), expectedUser?: string) {
  const client = requireSupabase();
  const { data: { user } } = await client.auth.getUser();
  if (!user || (expectedUser && user.id !== expectedUser)) throw new Error('Sua sessão expirou. Entre novamente.');
  const { error } = await client.from('reading_progress').upsert({
    book_id: bookId,
    user_id: user.id,
    progress: Math.max(0, Math.min(100, Math.round(progress))),
    last_read_at: new Date(readAt).toISOString(),
  }, { onConflict: 'book_id' });
  if (error) throw error;
}

export async function getBookUrl(book: Book) {
  const { data, error } = await requireSupabase().storage.from('books').createSignedUrl(book.file_path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
