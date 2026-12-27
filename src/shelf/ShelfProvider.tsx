import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compareChapterTitles } from "@shared/chapterNavigation";
import {
  changeOrganization,
  emptyOrganization,
  type Collection,
  type Organization,
} from "@shared/organization";
import { indexCollections } from "@shared/shelfGrouping";
import { mergeVolumeCollections, volumeCards } from "@shared/volumeShelf";

import { useAuth } from "../contexts/useAuth";
import { enrichLocalBook, needsEnrichment } from "./enrichment";
import {
  loadShelf,
  pushPending,
  refreshCloud,
  saveSync,
  type ShelfData,
  type ShelfEntry,
} from "./shelfData";
import { ShelfContext } from "./shelfContext";

const emptyShelf: ShelfData = {
  entries: [],
  organization: emptyOrganization,
  volumes: [],
  volumeHistory: {},
  metadata: {},
  sync: false,
};

export function ShelfProvider({ children }: { children: ReactNode }) {
  const { accountId } = useAuth();
  return (
    <AccountShelf key={accountId ?? "device"} account={accountId}>
      {children}
    </AccountShelf>
  );
}

function AccountShelf({ account, children }: { account: string | undefined; children: ReactNode }) {
  const [data, setData] = useState<ShelfData>(emptyShelf);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(Boolean(account));
  const [cloudError, setCloudError] = useState<string | null>(null);
  const request = useRef(0);
  const mounted = useRef(true);

  const reload = useCallback(async () => {
    const current = ++request.current;
    try {
      const next = await loadShelf(account);
      if (!mounted.current || current !== request.current) return;
      setData(next);
      setFailed(null);
    } catch (error) {
      if (!mounted.current || current !== request.current) return;
      setFailed(error instanceof Error ? error.message : "Não foi possível abrir o acervo.");
    } finally {
      if (mounted.current && current === request.current) setReady(true);
    }
  }, [account]);

  const refresh = useCallback(async () => {
    if (!account) return reload();
    setRefreshing(true);
    try {
      await refreshCloud(account);
      if (mounted.current) setCloudError(null);
      await pushPending(account, (await loadShelf(account)).entries);
    } catch (error) {
      if (mounted.current) {
        setCloudError(
          navigator.onLine && error instanceof Error
            ? error.message
            : "Sem conexão. As obras salvas neste aparelho continuam disponíveis.",
        );
      }
    } finally {
      if (mounted.current) setRefreshing(false);
    }
    await reload();
  }, [account, reload]);

  useEffect(() => {
    mounted.current = true;
    void Promise.resolve().then(reload).then(() => {
      if (mounted.current && account) void refresh();
    });
    const online = () => void refresh();
    window.addEventListener("online", online);
    return () => {
      mounted.current = false;
      window.removeEventListener("online", online);
    };
  }, [account, refresh, reload]);

  // Lê capas e dados editoriais dos arquivos novos, um de cada vez, em segundo plano.
  const attempted = useRef(new Set<string>());
  const enriching = useRef(false);
  useEffect(() => {
    if (enriching.current) return;
    const next = data.entries.find(
      ({ device }) =>
        device && !attempted.current.has(device.id) && needsEnrichment(device, data.metadata[device.id]),
    )?.device;
    if (!next) return;
    const timer = window.setTimeout(() => {
      attempted.current.add(next.id);
      enriching.current = true;
      void enrichLocalBook(next, data.metadata[next.id])
        .catch((error: unknown) => console.warn("Capa ou metadados indisponíveis.", error))
        .then(() => {
          enriching.current = false;
          if (mounted.current) void reload();
        });
    }, 200);
    return () => window.clearTimeout(timer);
  }, [data, reload]);

  const organize = useCallback(
    async (change: (organization: Organization) => void) => {
      await changeOrganization(account, change);
      await reload();
    },
    [account, reload],
  );

  const setSync = useCallback(
    async (enabled: boolean) => {
      if (!account) return;
      await saveSync(account, enabled);
      await refresh();
    },
    [account, refresh],
  );

  const derived = useMemo(() => {
    const series = data.organization.groups.filter(({ kind }) => kind === "series");
    const volumeCollections: Collection[] = mergeVolumeCollections(
      data.organization.groups,
      data.volumes,
    );
    const index = indexCollections(data.entries, series, volumeCollections);
    const lookup = index.lookup as ReadonlyMap<string, ShelfEntry>;
    return {
      series,
      volumeCollections,
      index,
      lookup,
      volumeCards: volumeCards(volumeCollections, lookup, data.volumeHistory),
      categories: [
        ...new Set(data.entries.map(({ category }) => category).filter((name) => name !== undefined)),
      ]
        .filter(Boolean)
        .sort(compareChapterTitles),
    };
  }, [data]);

  const value = useMemo(
    () => ({
      ...data,
      ...derived,
      account,
      ready,
      failed,
      refreshing,
      cloudError,
      reload,
      refresh,
      organize,
      setSync,
    }),
    [account, cloudError, data, derived, failed, organize, ready, refresh, refreshing, reload, setSync],
  );

  return <ShelfContext.Provider value={value}>{children}</ShelfContext.Provider>;
}
