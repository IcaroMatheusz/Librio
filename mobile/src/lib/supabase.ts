import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;

const shelfAccountKey = 'librio:cloud-account:v1';
let shelfAccountWrites = Promise.resolve();
export type ShelfSession = { status: 'loading' } | { status: 'guest' } | { status: 'account'; userId: string; offline: boolean };
let shelfSession: ShelfSession = { status: 'loading' };
let initializing: Promise<void> | undefined;
let revision = 0;
const listeners = new Set<() => void>();

export function getShelfSession() { return shelfSession; }
export function subscribeShelfSession(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function setShelfSession(next: ShelfSession) {
  if (next.status === shelfSession.status && (next.status !== 'account' ||
    shelfSession.status === 'account' && next.userId === shelfSession.userId && next.offline === shelfSession.offline)) return;
  shelfSession = next;
  listeners.forEach((listener) => listener());
}

supabase?.auth.onAuthStateChange((event, session) => {
  const userId = session?.user.id;
  if (!userId && event !== 'SIGNED_OUT') return;
  revision += 1;
  setShelfSession(userId ? { status: 'account', userId, offline: false } : { status: 'guest' });
  shelfAccountWrites = shelfAccountWrites.then(() => userId
    ? AsyncStorage.setItem(shelfAccountKey, userId)
    : AsyncStorage.removeItem(shelfAccountKey)).catch(() => {});
});

export async function getShelfUserId() {
  const result = await supabase?.auth.getSession().catch((error: unknown) => ({ data: { session: null }, error }));
  const userId = result?.data.session?.user.id;
  if (userId || !isAuthRetryableFetchError(result?.error)) return userId;
  // The offline identity only selects this account's device files.
  // All online operations continue to use the Supabase session and RLS.
  await shelfAccountWrites;
  return await AsyncStorage.getItem(shelfAccountKey).catch(() => null) ?? undefined;
}

export function initializeShelfSession() {
  if (shelfSession.status !== 'loading') return Promise.resolve();
  if (initializing) return initializing;
  const request = revision;
  initializing = (async () => {
    const result = await supabase?.auth.getSession().catch((error: unknown) => ({ data: { session: null }, error }));
    const userId = result?.data.session?.user.id;
    if (userId) {
      if (request === revision) setShelfSession({ status: 'account', userId, offline: false });
      return;
    }
    // The last account grants only access to its local cache on a retryable failure.
    const offline = isAuthRetryableFetchError(result?.error);
    await shelfAccountWrites;
    const cached = offline ? await AsyncStorage.getItem(shelfAccountKey).catch(() => null) : null;
    if (request === revision) setShelfSession(cached ? { status: 'account', userId: cached, offline: true } : { status: 'guest' });
  })();
  return initializing;
}

export function requireSupabase() {
  if (!supabase) throw new Error('Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY no arquivo .env.');
  return supabase;
}
