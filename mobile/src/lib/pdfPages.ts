import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useMemo, useState } from 'react';
import { nativeMedia } from './nativeMedia';
import type { ReaderPage } from './reader';

const KEEP = 4;
let prepared = false;

/** A folder for this opening. What a killed process left behind goes away first. */
function newFolder(id: string) {
  const parent = new Directory(Paths.cache, 'librio-pdf-pages');
  if (!prepared && parent.exists) parent.delete();
  prepared = true;
  const folder = new Directory(parent, id);
  folder.create({ intermediates: true });
  return folder;
}

/** Pages of a PDF as image files, for what needs the picture itself and not only to show it. */
export function usePdfPages(uri: string | undefined) {
  const [document, setDocument] = useState<{ id: string; folder: Directory }>();
  useEffect(() => {
    const open = nativeMedia?.openPdfPages;
    if (!uri || !open || !nativeMedia?.exportPdfPage) return;
    const id = `pages-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const folder = newFolder(id);
    let active = true;
    let opened = false;
    const close = () => {
      if (opened) nativeMedia?.closePdfPages?.(id);
      if (folder.exists) folder.delete();
    };
    void open(id, uri).then((count) => {
      opened = count > 0;
      if (!active) close();
      else if (opened) setDocument({ id, folder });
    }).catch(() => {});
    return () => {
      active = false;
      setDocument(undefined);
      close();
    };
  }, [uri]);

  return useMemo(() => {
    if (!document) return undefined;
    const files: File[] = [];
    let created = 0;
    return async (page: number): Promise<ReaderPage> => {
      const target = new File(document.folder, `${created += 1}.jpg`);
      await nativeMedia!.exportPdfPage!(document.id, page, target.uri);
      files.push(target);
      while (files.length > KEEP) {
        const old = files.shift();
        if (old?.exists) old.delete();
      }
      return { uri: target.uri, aspectRatio: 0 };
    };
  }, [document]);
}
