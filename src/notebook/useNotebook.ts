import { useCallback, useEffect, useState } from "react";
import {
  changeNotebook,
  emptyNotebook,
  readNotebook,
  removeFrom,
  restoreTo,
  watchNotebook,
  type Notebook,
} from "@shared/notebook";

import { useShelf } from "../shelf/shelfContext";
import { errorText, useToast } from "../ui/toastContext";

export interface NotebookAccess {
  notebook: Notebook;
  /** Devolve se conseguiu guardar; a falha já foi avisada. */
  change: (change: (notebook: Notebook) => Notebook) => Promise<boolean>;
  remove: (kind: "marks" | "characters" | "maps", id: string, text: string) => Promise<void>;
}

/** Trechos, personagens e mapas de uma obra, guardados só neste computador. */
export function useNotebook(work: string): NotebookAccess {
  const { account } = useShelf();
  const notify = useToast();
  const [state, setState] = useState<{ work: string; account?: string; notebook: Notebook }>();

  useEffect(() => {
    let active = true;
    const receive = (notebook: Notebook) => active && setState({ work, account, notebook });
    const stop = watchNotebook(account, work, receive);
    readNotebook(account, work).then(receive, (error: unknown) => active && notify({ text: errorText(error), tone: "error" }));
    return () => {
      active = false;
      stop();
    };
  }, [account, notify, work]);

  const change = useCallback(
    async (apply: (notebook: Notebook) => Notebook) => {
      try {
        await changeNotebook(account, work, apply);
        return true;
      } catch (error) {
        notify({ text: errorText(error, "Não foi possível guardar. Tente novamente."), tone: "error" });
        return false;
      }
    },
    [account, notify, work],
  );

  const remove = useCallback(
    async (kind: "marks" | "characters" | "maps", id: string, text: string) => {
      let removed: Partial<Notebook> = {};
      const done = await change((notebook) => {
        removed = { [kind]: (notebook[kind] as { id: string }[]).filter((item) => item.id === id) };
        return removeFrom(notebook, kind, id);
      });
      if (done) notify({ text, action: { label: "Desfazer", onSelect: () => void change((notebook) => restoreTo(notebook, removed)) } });
    },
    [change, notify],
  );

  const notebook = state?.work === work && state.account === account ? state.notebook : emptyNotebook;
  return { notebook, change, remove };
}
