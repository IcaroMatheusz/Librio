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

supabase?.auth.onAuthStateChange((event, session) => {
  const userId = session?.user.id;
  if (!userId && event !== 'SIGNED_OUT') return;
  shelfAccountWrites = shelfAccountWrites.then(() => userId
    ? AsyncStorage.setItem(shelfAccountKey, userId)
    : AsyncStorage.removeItem(shelfAccountKey)).catch(() => {});
});

export async function getShelfUserId() {
  const result = await supabase?.auth.getSession().catch(() => null);
  const userId = result?.data.session?.user.id;
  if (userId || !isAuthRetryableFetchError(result?.error)) return userId;
  // The offline identity only selects this account's device files.
  // All online operations continue to use the Supabase session and RLS.
  await shelfAccountWrites;
  return await AsyncStorage.getItem(shelfAccountKey).catch(() => null) ?? undefined;
}

export function requireSupabase() {
  if (!supabase) throw new Error('Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY no arquivo .env.');
  return supabase;
}
