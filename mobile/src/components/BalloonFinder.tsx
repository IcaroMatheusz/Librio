import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { Balloon, BalloonPage, Box, Corrections } from '../lib/balloons';
import type { LoadPage } from './PageThumb';

const pageAsset = require('../../assets/balloon-finder.txt');
const modelAsset = require('../../../src/reader/balloons/vendor/baloes.onnx');
const wasmAsset = require('../../../src/reader/balloons/vendor/ort-wasm-simd-threaded.wasm');
const KEEP = 8;
const PATIENCE = 60_000;

type Files = { page: string; model: string; wasm: string };
type Reply = { type: 'found'; id: number; error?: string; aspectRatio?: number; balloons?: Balloon[]; picture?: string };
type Search = { key: string; page: number; boxes?: readonly Box[]; panels?: boolean };
type Portrait = { page: number; resolve: (picture: Picture) => void; reject: (error: Error) => void };
export type Picture = { uri: string; aspectRatio: number };

async function localUri(module: number) {
  const { localUri: uri } = await Asset.fromModule(module).downloadAsync();
  if (!uri) throw new Error('Recurso indisponível');
  return uri;
}

/** The page has to be a real file: only then may it read the model and the comic pages from the device. */
async function prepareFiles(): Promise<Files> {
  const [source, model, wasm] = await Promise.all([localUri(pageAsset), localUri(modelAsset), localUri(wasmAsset)]);
  const folder = new Directory(Paths.cache, 'librio-balloons');
  folder.create({ intermediates: true, idempotent: true });
  const page = new File(folder, 'finder.html');
  const html = await new File(source).text();
  if (!page.exists || await page.text() !== html) page.write(html);
  return { page: page.uri, model, wasm };
}

const searchKey = (page: number, rtl: boolean, boxes: readonly Box[] | undefined, panels = false) =>
  panels ? `${page}:panels:${rtl ? 'rtl' : 'ltr'}` : boxes ? `${page}:${JSON.stringify(boxes)}` : `${page}:${rtl ? 'rtl' : 'ltr'}`;

/**
 * Looks for the balloons of the wanted pages, one at a time and in that order, inside a hidden WebView.
 * `host` must stay on screen. `of` answers undefined while a page is not ready.
 */
export function useBalloonFinder({ load, wanted, rtl, corrections, panels = false }: {
  load: LoadPage | undefined; wanted: readonly number[]; rtl: boolean; corrections: Corrections | undefined;
  /** Panel by panel: looks for the panels instead of the balloons. */
  panels?: boolean;
}) {
  const [files, setFiles] = useState<Files>();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pages, setPages] = useState<ReadonlyMap<string, BalloonPage>>(() => new Map());
  const webView = useRef<WebView<object>>(null);
  const known = useRef(new Map<string, BalloonPage>());
  const queue = useRef<Search[]>([]);
  const portraits = useRef<Portrait[]>([]);
  const waiting = useRef<{ id: number; settle: (reply: Reply) => void }>(undefined);
  const busy = useRef(false);
  const alive = useRef(true);
  const requests = useRef(0);
  const errors = useRef(0);
  const loader = useRef(load);

  const giveUp = useCallback(() => {
    if (!alive.current) return;
    setFailed(true);
    waiting.current?.settle({ type: 'found', id: 0, error: 'Localizador interrompido' });
    portraits.current.splice(0).forEach(({ reject }) => reject(new Error('Localizador interrompido')));
  }, []);

  useEffect(() => {
    alive.current = true;
    void prepareFiles().then((next) => { if (alive.current) setFiles(next); }).catch(giveUp);
    return () => {
      alive.current = false;
      waiting.current?.settle({ type: 'found', id: 0, error: 'Leitura encerrada' });
      portraits.current.splice(0).forEach(({ reject }) => reject(new Error('Leitura encerrada')));
    };
  }, [giveUp]);

  const ask = useCallback((request: object) => new Promise<Reply>((resolve) => {
    const id = requests.current += 1;
    const timer = setTimeout(() => settle({ type: 'found', id, error: 'O localizador não respondeu' }), PATIENCE);
    function settle(reply: Reply) {
      clearTimeout(timer);
      waiting.current = undefined;
      resolve(reply);
    }
    waiting.current = { id, settle };
    webView.current?.injectJavaScript(`window.LibrioBalloons.find(${JSON.stringify({ id, ...request })});true;`);
  }), []);

  const next = useCallback(async () => {
    const read = loader.current;
    if (busy.current || !alive.current || !read) return;
    const portrait = portraits.current.shift();
    const search = portrait ? undefined : queue.current.find(({ key }) => !known.current.has(key));
    if (!portrait && !search) return;
    busy.current = true;
    try {
      const page = await read(portrait?.page ?? search!.page, new AbortController().signal);
      if (!alive.current) throw new Error('Leitura encerrada');
      const reply = await ask({ page: page.uri, ...(portrait ? { rtl: false, picture: true }
        : { rtl: search!.key.endsWith(':rtl'), boxes: search!.boxes, panels: search!.panels }) });
      if (reply.error || !reply.aspectRatio) throw new Error(reply.error);
      if (portrait) portrait.resolve({ uri: reply.picture!, aspectRatio: reply.aspectRatio });
      else {
        errors.current = 0;
        known.current.set(search!.key, { aspectRatio: reply.aspectRatio, balloons: reply.balloons! });
      }
    } catch (error) {
      if (portrait) portrait.reject(error instanceof Error ? error : new Error('Página indisponível'));
      else if (alive.current) {
        console.warn('Librio balloons:', error instanceof Error ? error.message : 'search failed');
        // One damaged page does not stop the mode; failures in a row do.
        errors.current += 1;
        if (errors.current >= 2) setFailed(true);
        known.current.set(search!.key, { aspectRatio: 0.72, balloons: [] });
      }
    }
    busy.current = false;
    if (!alive.current) return;
    if (search) {
      for (const old of known.current.keys()) {
        if (known.current.size <= KEEP) break;
        if (!queue.current.some(({ key }) => key === old)) known.current.delete(old);
      }
      setPages(new Map(known.current));
    }
    void next();
  }, [ask]);

  const list = panels ? wanted.map((page) => ({ page, panels: true, key: searchKey(page, rtl, undefined, true) }))
    : corrections ? wanted.map((page) => ({ page, boxes: corrections[page], key: searchKey(page, rtl, corrections[page]) })) : [];
  const signature = list.map(({ key }) => key).join();
  useLayoutEffect(() => {
    loader.current = load;
    queue.current = list;
  });
  useEffect(() => {
    if (ready) void next();
  }, [load, next, ready, signature]);

  /** A picture of the page itself, light enough to repeat in thumbnails. */
  const picture = useCallback((page: number) => new Promise<Picture>((resolve, reject) => {
    portraits.current.push({ page, resolve, reject });
    if (ready) void next();
  }), [next, ready]);

  function receive({ nativeEvent }: WebViewMessageEvent) {
    try {
      const message = JSON.parse(nativeEvent.data) as { type: 'ready' } | Reply;
      if (message.type === 'ready') {
        webView.current?.injectJavaScript(`window.LibrioBalloons.load(${JSON.stringify({ model: files!.model, wasm: files!.wasm })});true;`);
        setReady(true);
      } else if (message.type === 'found' && message.id === waiting.current?.id) waiting.current.settle(message);
    } catch { /* Ignore unrelated messages. */ }
  }

  return {
    failed,
    of: (page: number) => panels ? pages.get(searchKey(page, rtl, undefined, true))
      : corrections && pages.get(searchKey(page, rtl, corrections[page])),
    picture,
    host: files && !failed && (
      <View style={s.worker} pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <WebView<object> ref={webView} source={{ uri: files.page }} originWhitelist={['file://*']}
          allowFileAccess allowFileAccessFromFileURLs setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={({ url }) => url.startsWith('file://') && url.endsWith('/librio-balloons/finder.html')}
          onMessage={receive} onError={giveUp} onRenderProcessGone={giveUp} />
      </View>
    ),
  };
}

const s = StyleSheet.create({ worker: { position: 'absolute', width: 4, height: 4, opacity: 0 } });
