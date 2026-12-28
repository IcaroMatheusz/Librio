import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { Box } from '../../../src/reader/balloons/types';

export type { Box };
/** A cut-out ready to grow. Its own frame includes a small margin around `box`. */
/** `halo` is the blurred page around the balloon, in fractions of the page, for the blur highlight. */
export type Balloon = Box & { box: Box; picture: string; halo?: Box & { picture: string } };
export type BalloonPage = { aspectRatio: number; balloons: readonly Balloon[] };
export type Corrections = Readonly<Record<number, readonly Box[]>>;

export const canFindBalloons = Platform.OS === 'android';

// Same layout the desktop saves: pages counted from zero, boxes as fractions of the page.
const storageKey = (work: string) => 'librio:balloons:v1:' + work;
const round = (value: number) => Math.round(value * 1e4) / 1e4;
const isFraction = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1;

function parse(saved: string | null): Corrections {
  const corrections: Record<number, Box[]> = {};
  try {
    for (const [index, boxes] of Object.entries(JSON.parse(saved ?? '{}') as Record<string, unknown>)) {
      if (!Array.isArray(boxes)) continue;
      corrections[Number(index) + 1] = boxes
        .filter((box): box is number[] => Array.isArray(box) && box.length === 4 && box.every(isFraction))
        .map(([x, y, width, height]) => ({ x, y, width, height }));
    }
  } catch { /* Unreadable corrections go back to automatic. */ }
  return corrections;
}

/** Balloons corrected by hand, in reading order, kept on this device by work and page. */
export function useCorrections(work: string | undefined) {
  const [corrections, setCorrections] = useState<Corrections | undefined>(work ? undefined : {});
  const latest = useRef<Corrections>({});
  const writing = useRef(Promise.resolve());

  useEffect(() => {
    if (!work) return;
    let active = true;
    void AsyncStorage.getItem(storageKey(work)).catch(() => null).then((saved) => {
      if (!active) return;
      latest.current = parse(saved);
      setCorrections(latest.current);
    });
    return () => { active = false; };
  }, [work]);

  /** Without boxes the page goes back to automatic. */
  const save = useCallback((page: number, boxes: readonly Box[] | undefined): Promise<void> => {
    const next: Record<number, readonly Box[]> = { ...latest.current };
    if (boxes) next[page] = boxes.map(({ x, y, width, height }) => ({ x: round(x), y: round(y), width: round(width), height: round(height) }));
    else delete next[page];
    latest.current = next;
    setCorrections(next);
    if (!work) return Promise.resolve();
    const pages = Object.entries(next).map(([number, list]) => [Number(number) - 1, list.map(({ x, y, width, height }) => [x, y, width, height])]);
    const write = writing.current.then(() => pages.length
      ? AsyncStorage.setItem(storageKey(work), JSON.stringify(Object.fromEntries(pages))) : AsyncStorage.removeItem(storageKey(work)));
    writing.current = write.catch(() => {});
    return write;
  }, [work]);

  return { corrections, save };
}
