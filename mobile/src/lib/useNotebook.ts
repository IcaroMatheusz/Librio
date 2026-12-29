import { useCallback, useEffect, useState } from 'react';
import { useFeedback } from '../components/AppSheet';
import { changeNotebook, emptyNotebook, readNotebook, watchNotebook, type Notebook } from './notebook';

export type NotebookAccess = { notebook: Notebook; loaded: boolean; change: (change: (notebook: Notebook) => Notebook) => Promise<boolean> };

/** Trechos, personagens e mapas de uma obra, guardados só neste aparelho. */
export function useNotebook(account: string | undefined, work: string | undefined): NotebookAccess {
  const notify = useFeedback();
  const [state, setState] = useState<{ work: string; account?: string; notebook: Notebook }>();
  useEffect(() => {
    if (!work) return;
    let active = true;
    const receive = (notebook: Notebook) => { if (active) setState({ work, account, notebook }); };
    const stop = watchNotebook(account, work, receive);
    readNotebook(account, work).then(receive, (error) => {
      if (active) notify('Anotações indisponíveis', error instanceof Error ? error.message : undefined);
    });
    return () => { active = false; stop(); };
  }, [account, notify, work]);
  const change = useCallback(async (apply: (notebook: Notebook) => Notebook) => {
    if (!work) return false;
    try {
      await changeNotebook(account, work, apply);
      return true;
    } catch (error) {
      notify('Não foi possível guardar', error instanceof Error ? error.message : undefined);
      return false;
    }
  }, [account, notify, work]);
  const loaded = !!work && state?.work === work && state.account === account;
  return { notebook: loaded ? state.notebook : emptyNotebook, loaded, change };
}
