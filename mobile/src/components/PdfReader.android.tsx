import { requireNativeView, uuid } from 'expo';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { PagedReader } from './PagedReader';
import PdfDocument, { type PdfReaderProps } from './PdfDocument';
import { nativeMedia } from '../lib/nativeMedia';
import { positionInChapter } from '../lib/chapterNavigation';

export type { PdfReaderProps, ReadingMode } from './PdfDocument';

type PdfPageProps = ViewProps & {
  request: { document: string; page: number; resolution: number };
  onPageReady: (event: NativeSyntheticEvent<{ aspectRatio: number }>) => void;
  onPageError: () => void;
};
const PdfPage = nativeMedia?.openPdfPages ? requireNativeView<PdfPageProps>('LibrioMedia') : null;

export default function PdfReader(props: PdfReaderProps) {
  const [fallback, setFallback] = useState(false);
  if (!PdfPage || fallback || props.readingMode === 'vertical') return <PdfDocument {...props} />;
  return <PdfPages key={props.uri} {...props} fallback={() => setFallback(true)} />;
}

function PdfPages({ uri, initialPage, initialProgress, fallback, ...props }: PdfReaderProps & { fallback: () => void }) {
  const [document, setDocument] = useState<{ id: string; count: number }>();
  const onFailure = useRef(fallback);
  useLayoutEffect(() => { onFailure.current = fallback; }, [fallback]);

  useEffect(() => {
    const id = uuid.v4();
    let active = true;
    let opened = false;
    const open = nativeMedia?.openPdfPages;
    if (!open) return;
    void open(id, uri).then((count) => {
      opened = true;
      if (!active) {
        nativeMedia?.closePdfPages?.(id);
        return;
      }
      if (count > 0) setDocument({ id, count });
      else onFailure.current();
    }).catch(() => {
      if (active) onFailure.current();
    });
    return () => {
      active = false;
      if (opened) nativeMedia?.closePdfPages?.(id);
    };
  }, [uri]);

  if (!document || !PdfPage) return <View style={styles.fill} />;
  const Page = PdfPage;
  return (
    <PagedReader count={document.count} initialPage={positionInChapter(document.count, initialPage, initialProgress)}
      command={props.command} manga={props.readingMode === 'manga'} fade={props.fade} slide={props.slide} flip={props.flip}
      onPage={props.onPage} onTap={props.onTap} onStep={props.onStep} onError={fallback}
      renderPage={({ page, resolution, onReady, onError }) => (
        <Page accessible={false} style={StyleSheet.absoluteFill}
          request={{ document: document.id, page, resolution }}
          onPageReady={({ nativeEvent }) => onReady(nativeEvent.aspectRatio)} onPageError={onError} />
      )}
    />
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
