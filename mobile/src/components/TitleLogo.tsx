import { useEffect, useState, type ReactElement } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { logoBox } from '../lib/logo';

/** The logo in place of the title. Without one, or if it does not open, the written title stays. */
export function TitleLogo({ uri, title, maxHeight, children }: { uri?: string; title: string; maxHeight: number; children: ReactElement }) {
  const [room, setRoom] = useState(0);
  const [size, setSize] = useState<{ uri: string; aspect: number }>();
  useEffect(() => {
    if (!uri) return;
    let active = true;
    Image.getSize(uri, (width, height) => { if (active && width && height) setSize({ uri, aspect: width / height }); },
      () => { if (active) setSize(undefined); });
    return () => { active = false; };
  }, [uri]);
  if (!uri || size?.uri !== uri) return children;
  return <View accessible accessibilityRole="header" accessibilityLabel={title} style={s.room}
    onLayout={({ nativeEvent: { layout } }) => setRoom(layout.width)}>
    {room > 0 && <Image accessible={false} source={{ uri }} resizeMode="contain" resizeMethod="scale" style={logoBox(size.aspect, room, maxHeight)}
      onError={() => setSize(undefined)} />}
  </View>;
}

const s = StyleSheet.create({ room: { width: '100%', marginBottom: 4 } });
