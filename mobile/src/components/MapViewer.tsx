import { useEffect, useState } from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LibraryIconButton, libraryInk, libraryType } from '../design/libraryTheme';
import type { BookMapImage } from '../lib/notebook';
import { ZoomableComicPage } from './ZoomableComicPage';

/** Mapa em tela cheia sobre a leitura: fechar volta exatamente ao mesmo ponto. */
export function MapViewer({ map, onClose }: { map: BookMapImage; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [aspect, setAspect] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const zoomOwner = useSharedValue(0);
  const scrollEnabled = useSharedValue(true);
  useEffect(() => {
    let active = true;
    Image.getSize(map.image, (width, height) => { if (active) setAspect(width / Math.max(1, height)); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [map.image]);
  return <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
    <GestureHandlerRootView style={[s.screen, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={s.header}>
        <Text accessibilityRole="header" numberOfLines={1} style={[libraryType.label, s.title]}>{map.title}</Text>
        <LibraryIconButton label="Fechar o mapa" icon="x" color={libraryInk.white} onPress={onClose} />
      </View>
      <View style={s.stage} onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
        {failed && <Text style={[libraryType.body, s.failed]}>Não foi possível abrir este mapa.</Text>}
        {!!aspect && size.width > 0 && <ZoomableComicPage number={1} aspectRatio={aspect} width={size.width} height={size.height} vertical={false}
          zoomed={zoomed} onZoomChange={setZoomed} zoomOwner={zoomOwner} scrollEnabled={scrollEnabled} onTap={() => {}}>
          {/* Sem reduzir a imagem ao decodificar: ampliada, ela continua nítida. */}
          <Image source={{ uri: map.image }} accessibilityLabel={map.title} resizeMode="contain" resizeMethod="scale" style={StyleSheet.absoluteFill} />
        </ZoomableComicPage>}
      </View>
      <Text style={[libraryType.caption, s.hint]}>Afaste dois dedos ou toque duas vezes para ampliar.</Text>
    </GestureHandlerRootView>
  </Modal>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0F111A' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 18, paddingRight: 6 },
  title: { flex: 1, color: libraryInk.white },
  stage: { flex: 1, overflow: 'hidden' },
  failed: { color: libraryInk.softOnHero, textAlign: 'center', padding: 24 },
  hint: { color: libraryInk.softOnHero, textAlign: 'center', paddingVertical: 10 },
});
