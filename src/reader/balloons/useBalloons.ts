import { useEffect, useRef, useState } from "react";

import type { PageSource } from "../pageSource";
import type { Balloon, Box, FindReply, FindRequest } from "./types";
import type { Corrections } from "./useCorrections";

const KEEP = 12;
const SHARED: readonly Balloon[] = [];

/** Identifica a página e como achar os balões dela: pelo sentido ou pela correção salva. */
const pageKey = (index: number, rtl: boolean, boxes: readonly Box[] | undefined, panels: boolean) =>
  panels
    ? `${index}:${rtl ? "rtl" : "ltr"}:panels`
    : boxes
    ? `${index}:fixed:${boxes.map(({ x, y, width, height }) => [x, y, width, height].join("_")).join("|")}`
    : `${index}:${rtl ? "rtl" : "ltr"}`;

function parseKey(key: string): { index: number; rtl: boolean; boxes?: Box[]; panels?: boolean } {
  const [index, sense, fixed] = key.split(":");
  if (fixed === "panels") return { index: Number(index), rtl: sense === "rtl", panels: true };
  if (fixed === undefined) return { index: Number(index), rtl: sense === "rtl" };
  const boxes = fixed === "" ? [] : fixed.split("|").map((item) => {
    const [x, y, width, height] = item.split("_").map(Number);
    return { x, y, width, height };
  });
  return { index: Number(index), rtl: false, boxes };
}

/**
 * Procura os balões das páginas pedidas, na ordem do pedido e uma de cada vez,
 * fora da linha principal. Devolve `undefined` enquanto a página não está pronta.
 */
export function useBalloons(
  source: PageSource,
  wanted: readonly number[],
  rtl: boolean,
  corrections: Corrections,
  enabled: boolean,
  /** Quadro a quadro: procura os quadros em vez dos balões. */
  panels = false,
) {
  const [pages, setPages] = useState<ReadonlyMap<string, readonly Balloon[]>>(() => new Map());
  const [failed, setFailed] = useState(false);
  const worker = useRef<Worker>(undefined);
  const known = useRef(new Map<string, readonly Balloon[]>());
  const queue = useRef<string[]>([]);
  const busy = useRef(false);
  const errors = useRef(0);
  const keyOf = (index: number) => pageKey(index, rtl, corrections[index], panels);
  const list = enabled ? wanted.map(keyOf).join() : "";

  useEffect(() => {
    if (!enabled) return;
    const found = known.current;
    const current = new Worker(new URL("./finder.worker.ts", import.meta.url), { type: "module" });
    worker.current = current;
    current.onerror = () => setFailed(true);
    return () => {
      current.terminate();
      worker.current = undefined;
      busy.current = false;
      queue.current = [];
      found.forEach((balloons) => balloons.forEach(({ picture, halo }) => {
        picture.close();
        halo?.picture.close();
      }));
      found.clear();
      errors.current = 0;
      setPages(new Map());
      setFailed(false);
    };
  }, [enabled, source]);

  useEffect(() => {
    if (!list) return;
    queue.current = list.split(",");

    function store(key: string, balloons: readonly Balloon[]) {
      const found = known.current;
      found.set(key, balloons);
      for (const old of found.keys()) {
        if (found.size <= KEEP) break;
        if (queue.current.includes(old)) continue;
        found.get(old)!.forEach(({ picture, halo }) => {
        picture.close();
        halo?.picture.close();
      });
        found.delete(old);
      }
      setPages(new Map(found));
    }

    async function next() {
      const target = worker.current;
      const key = queue.current.find((item) => !known.current.has(item));
      if (busy.current || !target || !key) return;
      busy.current = true;
      const { index, ...request } = parseKey(key);
      try {
        const page = await source.bitmap(index);
        const reply = await new Promise<FindReply>((resolve) => {
          target.onmessage = ({ data }: MessageEvent<FindReply>) => resolve(data);
          target.postMessage({ id: index, page, ...request } satisfies FindRequest, [page]);
        });
        if (worker.current !== target) return;
        if ("error" in reply) throw new Error(reply.error);
        errors.current = 0;
        store(key, reply.balloons);
      } catch (error) {
        if (worker.current !== target) return;
        console.error("Não foi possível procurar os balões:", error);
        // Uma página com defeito não interrompe o modo; falhas seguidas, sim.
        errors.current += 1;
        if (errors.current >= 2) setFailed(true);
        store(key, SHARED);
      }
      busy.current = false;
      void next();
    }
    void next();
  }, [list, source]);

  return { failed, of: (index: number) => pages.get(keyOf(index)) };
}
