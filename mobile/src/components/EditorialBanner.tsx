import { useRef, useState, type PropsWithChildren } from 'react';
import { Image, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { LibraryButton, LibraryIconButton, libraryGradients, libraryInk, libraryType } from '../design/libraryTheme';
import { bannerFrame, bannerGeometry, defaultBannerFrame, type BannerFrame } from '../lib/bannerFraming';

export function BannerArt({ uri, frame, blur, onMove, shade = true, onImageError }: {
  uri?: string; frame?: BannerFrame; blur?: boolean; shade?: boolean;
  onMove?: (value: BannerFrame) => void; onImageError?: (uri: string) => void;
}) {
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [natural, setNatural] = useState<{ width: number; height: number; uri: string }>();
  const [failed, setFailed] = useState<string>();
  const geometry = natural?.uri === uri && natural
    ? bannerGeometry(viewport.width, viewport.height, natural.width, natural.height, frame) : undefined;
  const origin = useRef<{ frame: BannerFrame; x: number; y: number }>(null);
  function start({ nativeEvent }: GestureResponderEvent) {
    origin.current = { frame: bannerFrame(frame), x: nativeEvent.pageX, y: nativeEvent.pageY };
  }
  function move({ nativeEvent }: GestureResponderEvent) {
    const initial = origin.current;
    if (!geometry || !onMove || !initial) return;
    const travelX = geometry.width - viewport.width;
    const travelY = geometry.height - viewport.height;
    onMove(bannerFrame({ ...initial.frame,
      x: travelX > 1 ? initial.frame.x - (nativeEvent.pageX - initial.x) / travelX : initial.frame.x,
      y: travelY > 1 ? initial.frame.y - (nativeEvent.pageY - initial.y) / travelY : initial.frame.y,
    }));
  }
  return <View style={s.art} pointerEvents={onMove ? 'auto' : 'none'}
    onMoveShouldSetResponder={onMove ? () => true : undefined}
    onResponderGrant={onMove ? start : undefined} onResponderMove={onMove ? move : undefined}
    onLayout={({ nativeEvent: { layout } }) => setViewport((current) =>
      current.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height })}>
    {uri && uri !== failed && <Image accessible={false} source={{ uri }} resizeMode="cover" blurRadius={blur ? 16 : 0}
      style={geometry ? [s.image, geometry] : s.centered}
      onError={() => { setFailed(uri); onImageError?.(uri); }} onLoad={({ nativeEvent }) => {
        const target = (nativeEvent as unknown as { target?: { naturalWidth?: number; naturalHeight?: number } }).target;
        const width = nativeEvent.source?.width || target?.naturalWidth;
        const height = nativeEvent.source?.height || target?.naturalHeight;
        if (width && height) setNatural({ uri, width, height });
      }} />}
    {shade && <View pointerEvents="none" style={s.shade} />}
  </View>;
}

export function BannerPreview({ uri, frame, change }: { uri: string; frame?: BannerFrame; change: (frame: BannerFrame) => void }) {
  const value = bannerFrame(frame);
  return <View style={s.editor}>
    <View style={s.preview}>
      <BannerArt uri={uri} frame={value} onMove={change} />
      <View pointerEvents="none" style={s.previewCaption}>
        <Text style={[libraryType.label, { color: libraryInk.white }]}>Prévia do banner</Text>
      </View>
    </View>
    <View style={s.controls}>
      <LibraryIconButton label="Mover banner à esquerda" icon="arrow-left" onPress={() => change(bannerFrame({ ...value, x: value.x + 0.1 }))} />
      <LibraryIconButton label="Mover banner à direita" icon="arrow-right" onPress={() => change(bannerFrame({ ...value, x: value.x - 0.1 }))} />
      <LibraryIconButton label="Mover banner para cima" icon="arrow-up" onPress={() => change(bannerFrame({ ...value, y: value.y + 0.1 }))} />
      <LibraryIconButton label="Mover banner para baixo" icon="arrow-down" onPress={() => change(bannerFrame({ ...value, y: value.y - 0.1 }))} />
      <LibraryIconButton label="Diminuir zoom do banner" icon="zoom-out" disabled={value.zoom <= 1} onPress={() => change(bannerFrame({ ...value, zoom: value.zoom - 0.2 }))} />
      <LibraryIconButton label="Aumentar zoom do banner" icon="zoom-in" disabled={value.zoom >= 2.6} onPress={() => change(bannerFrame({ ...value, zoom: value.zoom + 0.2 }))} />
    </View>
    <LibraryButton label="Restaurar enquadramento" variant="quiet" onPress={() => change(defaultBannerFrame)} />
  </View>;
}

export function EditorialBanner({ uri, frame, blur, wide, children }: PropsWithChildren<{
  uri?: string; frame?: BannerFrame; blur?: boolean; wide?: boolean;
}>) {
  return <View style={[s.hero, wide && s.heroWide]}>
    <BannerArt uri={uri} frame={frame} blur={blur} />
    {children}
  </View>;
}

const s = StyleSheet.create({
  art: { position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: libraryInk.hero, backgroundImage: libraryGradients.hero },
  image: { position: 'absolute' },
  centered: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  shade: { position: 'absolute', inset: 0, backgroundColor: 'rgba(17,18,30,0.28)',
    backgroundImage: 'linear-gradient(0deg, rgba(17,18,30,0.94) 0%, rgba(17,18,30,0.51) 49%, rgba(17,18,30,0.12) 100%)' },
  hero: { flexDirection: 'row', alignItems: 'flex-end', padding: 16, gap: 14, borderRadius: 13, overflow: 'hidden', minHeight: 214 },
  heroWide: { minHeight: 300, padding: 26, gap: 20 },
  preview: { aspectRatio: 1.8, borderRadius: 10, overflow: 'hidden', justifyContent: 'flex-end' },
  previewCaption: { padding: 12 },
  editor: { gap: 4 },
  controls: { flexDirection: 'row', flexWrap: 'wrap' },
});
