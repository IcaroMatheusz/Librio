import { toByteArray } from 'base64-js';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { LibraryButton, libraryType, useLibraryTheme } from '../design/libraryTheme';
import { bookArtFolder, readCoverArt } from '../lib/bookArt';
import { logoCutterPage } from '../lib/logoCutterPage';
import { logoFits } from '../lib/logo';
import { newLibraryId } from '../lib/organization';
import type { LocalBook } from '../lib/types';
import { AppSheet } from './AppSheet';

type Message = { type: 'ready' } | { type: 'state'; empty: boolean } | { type: 'error'; message: string }
  | { type: 'logo'; width: number; height: number; data: string };

/** Marks the logo on the cover and clears what is around the letters. Nothing leaves the device. */
export function LogoCutter({ book, cover, onCut, onClose }: { book?: LocalBook; cover?: string; onCut: (uri: string) => void; onClose: () => void }) {
  const { colors } = useLibraryTheme();
  const { height } = useWindowDimensions();
  const [source] = useState({ book, cover });
  const [files, setFiles] = useState<{ page: string; cover: string }>();
  const [usable, setUsable] = useState(false);
  const [error, setError] = useState('');
  const webView = useRef<WebView<object>>(null);

  useEffect(() => {
    const controller = new AbortController();
    const folder = bookArtFolder();
    const reading = (async () => {
      const cover = await readCoverArt(source.book, source.cover, folder, controller.signal);
      const page = new File(folder, 'logo.html');
      const theme = `<style>:root{--raised:${colors.raised};--text:${colors.text};--secondary:${colors.secondary};--accent:${colors.accent};--danger:${colors.danger}}</style>`;
      page.write(logoCutterPage.replace('</head>', theme + '</head>'));
      if (!controller.signal.aborted) setFiles({ page: page.uri, cover });
    })().catch((failure) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Não foi possível abrir a capa.');
    });
    return () => {
      controller.abort();
      void reading.finally(() => { if (folder.exists) folder.delete(); });
    };
    // The colors are the ones from the moment the sheet opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  function receive({ nativeEvent }: WebViewMessageEvent) {
    try {
      const message = JSON.parse(nativeEvent.data) as Message;
      if (message.type === 'ready') webView.current?.injectJavaScript(`window.LibrioLogo.open(${JSON.stringify(files!.cover)});true;`);
      else if (message.type === 'state') { setUsable(!message.empty); setError(''); }
      else if (message.type === 'error') setError(message.message);
      else if (!logoFits(message)) setError('O recorte ficou pequeno demais. Marque uma área maior.');
      else {
        const folder = new Directory(Paths.document, 'librio-editorial-art');
        folder.create({ intermediates: true, idempotent: true });
        const target = new File(folder, `${newLibraryId()}.png`);
        target.write(toByteArray(message.data));
        onCut(target.uri);
      }
    } catch { setError('Não foi possível guardar a logo. Tente de novo.'); }
  }

  return <AppSheet title="Recortar logo da capa" visible scroll={false} onClose={onClose} footer={
    <LibraryButton label="Usar este recorte" icon="check" disabled={!usable}
      onPress={() => webView.current?.injectJavaScript('window.LibrioLogo.save();true;')} />}>
    {!!error && <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.danger }]}>{error}</Text>}
    {!files && !error && <Text accessibilityLiveRegion="polite" style={[libraryType.body, { color: colors.secondary }]}>Abrindo a capa…</Text>}
    {files && <View style={{ height: height * 0.66, flexShrink: 1 }}>
      <WebView<object> ref={webView} source={{ uri: files.page }} originWhitelist={['file://*']} style={s.page}
        allowFileAccess allowFileAccessFromFileURLs setSupportMultipleWindows={false} overScrollMode="never" textZoom={100}
        onShouldStartLoadWithRequest={({ url }) => url.startsWith('file://') && url.endsWith('/logo.html')} onMessage={receive}
        onError={() => setError('Não foi possível abrir a capa.')} onRenderProcessGone={() => setError('Não foi possível abrir a capa.')} />
    </View>}
  </AppSheet>;
}

const s = StyleSheet.create({ page: { flex: 1, backgroundColor: 'transparent' } });
