import { createContext, useContext } from "react";
import type { Collection, Organization } from "@shared/organization";
import type { VolumeCardModel } from "@shared/volumeShelf";
import type { indexCollections } from "@shared/shelfGrouping";

import type { ShelfData, ShelfEntry } from "./shelfData";

export interface ShelfContextValue extends ShelfData {
  account: string | undefined;
  ready: boolean;
  failed: string | null;
  refreshing: boolean;
  /** O catálogo da nuvem não respondeu; o que aparece é a última cópia salva. */
  cloudError: string | null;
  series: Collection[];
  volumeCollections: Collection[];
  volumeCards: VolumeCardModel[];
  lookup: ReadonlyMap<string, ShelfEntry>;
  index: ReturnType<typeof indexCollections>;
  categories: string[];
  reload: () => Promise<void>;
  refresh: () => Promise<void>;
  organize: (change: (data: Organization) => void) => Promise<void>;
  setSync: (enabled: boolean) => Promise<void>;
}

export const ShelfContext = createContext<ShelfContextValue | null>(null);

export function useShelf(): ShelfContextValue {
  const shelf = useContext(ShelfContext);
  if (!shelf) throw new Error("useShelf deve ser usado dentro de ShelfProvider");
  return shelf;
}
