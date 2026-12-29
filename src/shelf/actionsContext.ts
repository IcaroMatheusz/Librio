import { createContext, useContext } from "react";
import type { Collection } from "@shared/organization";

import { type MenuAnchor } from "../ui/styles";
import type { ShelfEntry } from "./shelfData";

export interface ShelfActions {
  addFiles: () => Promise<void>;
  addFolder: () => Promise<void>;
  addDropped: (files: File[]) => Promise<void>;
  detectSeries: () => void;
  /** Cria uma coleção já com as obras indicadas. */
  createCollection: (kind: Collection["kind"], works?: ShelfEntry[]) => void;
  editCollection: (collection: Collection) => void;
  editWork: (entry: ShelfEntry) => void;
  editBanner: (entry: ShelfEntry) => void;
  editMany: (entries: ShelfEntry[]) => void;
  addToVolume: (entries: ShelfEntry[]) => void;
  renameCategory: (category: string) => void;
  openWorkMenu: (entry: ShelfEntry, anchor: MenuAnchor) => void;
  openCollectionMenu: (collection: Collection, anchor: MenuAnchor) => void;
}

export const ShelfActionsContext = createContext<ShelfActions | null>(null);

export function useShelfActions(): ShelfActions {
  const actions = useContext(ShelfActionsContext);
  if (!actions) throw new Error("useShelfActions deve ser usado dentro de ShelfActionsProvider");
  return actions;
}
