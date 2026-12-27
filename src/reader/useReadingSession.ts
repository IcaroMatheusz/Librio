import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReadingContext } from "@shared/organization";
import { createReadingActivity, storeActivity } from "@shared/readingActivity";
import { recordReading, recordVolumeAccess, type Checkpoint } from "@shared/readingHistory";
import { estimateRemaining, sampleReadingPace, type ReadingPace } from "@shared/readingPace";
import type { ReadingFormat } from "@shared/types";

import { progressKeyOf, pushProgress, type ShelfEntry } from "../shelf/shelfData";

export interface ReadingPosition {
  percent: number;
  /** Fração da obra já lida, de 0 a 1, para estimar o tempo. */
  fraction: number;
  page?: number;
  pageCount?: number;
  epubWord?: number;
  words?: number;
  final: boolean;
}

/** Registra posição exata, ritmo e tempo de leitura de uma obra aberta. */
export function useReadingSession(
  entry: ShelfEntry,
  context: ReadingContext | undefined,
  account: string | undefined,
  sync: boolean,
) {
  const [position, setPosition] = useState<ReadingPosition>();
  const [syncFailed, setSyncFailed] = useState(false);
  const [shownPace, setShownPace] = useState<ReadingPace>(entry.checkpoint.pace ?? { seconds: 0, fraction: 0 });
  const pace = useRef(shownPace);
  const previous = useRef<{ fraction: number; at: number }>(undefined);
  const pending = useRef<Checkpoint>(undefined);
  const saveTimer = useRef(0);
  const pushTimer = useRef(0);
  const target = useRef({ entry, context, account, sync });
  useEffect(() => {
    target.current = { entry, context, account, sync };
  });

  const activity = useMemo(
    () =>
      createReadingActivity(
        { id: entry.key, title: entry.title, format: entry.format as ReadingFormat, context },
        crypto.randomUUID(),
        (record) => void storeActivity(record, account).catch(() => {}),
      ),
    // Uma sessão por obra aberta; mudanças de título não a dividem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entry.key, account],
  );

  const flush = useCallback((push: boolean) => {
    window.clearTimeout(saveTimer.current);
    const checkpoint = pending.current;
    if (!checkpoint) return;
    const { entry, account, sync } = target.current;
    void recordReading(progressKeyOf(entry), checkpoint)
      .then(async () => {
        if (!push || !account || !sync) return;
        await pushProgress(account, entry, checkpoint);
        setSyncFailed(false);
      })
      .catch((error: unknown) => {
        // A posição continua neste aparelho e é reenviada na próxima atualização.
        console.warn("Progresso ainda não sincronizado.", error);
        setSyncFailed(true);
      });
  }, []);

  const report = useCallback(
    (next: ReadingPosition) => {
      const now = Date.now();
      const { context, account, sync } = target.current;
      const last = previous.current;
      if (last && last.fraction !== next.fraction) {
        pace.current = sampleReadingPace(
          pace.current,
          last.fraction,
          next.fraction,
          (now - last.at) / 1000,
          next.pageCount ?? 0,
        );
        setShownPace(pace.current);
      }
      if (!last || last.fraction !== next.fraction) previous.current = { fraction: next.fraction, at: now };
      activity.show(
        { unit: next.page ?? next.epubWord, progress: next.percent, final: next.final },
        now,
      );
      pending.current = {
        percent: next.percent,
        page: next.page,
        epubWord: next.epubWord,
        pageCount: next.pageCount,
        pace: pace.current.fraction > 0 ? pace.current : undefined,
        lastReadAt: now,
        context,
        pendingCloud: Boolean(account && sync),
      };
      setPosition(next);
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => flush(false), 350);
      window.clearTimeout(pushTimer.current);
      pushTimer.current = window.setTimeout(() => flush(true), 3000);
    },
    [activity, flush],
  );

  useEffect(() => {
    const { context, account } = target.current;
    if (context?.kind === "volume") {
      void recordVolumeAccess(account, context.id, Date.now()).catch(() => {});
    }
    const resume = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) activity.activate(Date.now());
    };
    const pause = () => {
      activity.pause(Date.now());
      flush(true);
    };
    const visibility = () => (document.visibilityState === "visible" ? resume() : pause());
    const interact = () => activity.interact(Date.now());
    resume();
    const ticker = window.setInterval(() => activity.tick(Date.now()), 5000);
    window.addEventListener("focus", resume);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", visibility);
    for (const name of ["pointermove", "pointerdown", "keydown", "wheel"] as const) {
      window.addEventListener(name, interact, { passive: true });
    }
    return () => {
      window.clearInterval(ticker);
      window.clearTimeout(pushTimer.current);
      pause();
      window.removeEventListener("focus", resume);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", visibility);
      for (const name of ["pointermove", "pointerdown", "keydown", "wheel"] as const) {
        window.removeEventListener(name, interact);
      }
    };
  }, [activity, flush]);

  const remaining =
    position &&
    estimateRemaining(
      shownPace,
      position.final ? 1 : Math.min(0.999, position.fraction),
      entry.format,
      position.pageCount ?? 0,
      position.words ?? 0,
      0,
    );

  return { report, remaining, syncFailed };
}
