import { useCallback, useMemo } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { newLibraryId } from './organization';
import { createReadingActivity, storeActivity, type ActivityWork } from './readingActivity';

export function useReadingActivity(work: ActivityWork | undefined, ready: boolean, account?: string) {
  const activity = useMemo(() => work ? createReadingActivity(work, newLibraryId(), (record) => {
    void storeActivity(record, account).catch(() => {});
  }) : undefined, [work, account]);

  useFocusEffect(useCallback(() => {
    if (!activity || !ready) return;
    const visible = () => Platform.OS !== 'web' || document.visibilityState === 'visible';
    const activate = () => {
      if (visible() && (AppState.currentState === 'active' || AppState.currentState === null)) activity.activate(Date.now());
    };
    const pause = () => activity.pause(Date.now());
    activate();
    const state = AppState.addEventListener('change', (value) => { if (value === 'active') activate(); else pause(); });
    const blur = Platform.OS === 'android' ? AppState.addEventListener('blur', pause) : undefined;
    const focus = Platform.OS === 'android' ? AppState.addEventListener('focus', activate) : undefined;
    const visibility = () => { if (visible()) activate(); else pause(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', visibility);
    const ticker = setInterval(() => activity.tick(Date.now()), 3000);
    return () => {
      clearInterval(ticker);
      state.remove();
      blur?.remove();
      focus?.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', visibility);
      pause();
    };
  }, [activity, ready]));

  const interact = useCallback(() => activity?.interact(Date.now()), [activity]);
  return useMemo(() => ({
    interact,
    show(unit: number | undefined, progress: number, final: boolean) { activity?.show({ unit, progress, final }, Date.now()); },
  }), [activity, interact]);
}
