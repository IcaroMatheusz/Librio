import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { TapLayout } from './tapZones';

const SHOW_FOR = 2200;
const seenKey = 'librio:tap-zones-seen:v1';

/** Shows the zones the first time the reader opens and whenever their layout changes. */
export function useZonePreview(layout: TapLayout, inverted: boolean, rtl: boolean) {
  const [shown, setShown] = useState(false);
  const [last, setLast] = useState({ layout, inverted, rtl });
  if (last.layout !== layout || last.inverted !== inverted || last.rtl !== rtl) {
    setLast({ layout, inverted, rtl });
    setShown(true);
  }
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(seenKey).then((seen) => {
      if (!active || seen) return;
      setShown(true);
      return AsyncStorage.setItem(seenKey, '1');
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(false), SHOW_FOR);
    return () => clearTimeout(timer);
  }, [shown, last]);
  return { shown, show: () => setShown(true), hide: () => setShown(false) };
}
