import { useEffect, useSyncExternalStore } from 'react';
import { getShelfSession, initializeShelfSession, subscribeShelfSession } from './supabase';

export function useShelfSession() {
  const session = useSyncExternalStore(subscribeShelfSession, getShelfSession, getShelfSession);
  useEffect(() => { void initializeShelfSession(); }, []);
  return session;
}
