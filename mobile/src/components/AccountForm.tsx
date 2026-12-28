import { useState, type PropsWithChildren } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Lucide } from '@react-native-vector-icons/lucide';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { libraryType, useLibraryTheme } from '../design/libraryTheme';
import { BrandLogo } from './BrandLogo';
import { wallpapers, type Wallpaper, type WallpaperName } from '../config/wallpapers';
import { FormScrollView } from './FormScrollView';
import { useResponsiveLayout } from './atoms';

function Artwork({ name, style }: { name: WallpaperName; style: StyleProp<ViewStyle> }) {
  const { colors } = useLibraryTheme();
  const reduced = useReducedMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const { source, size, focus }: Wallpaper = wallpapers[name];
  const scale = Math.max(box.width / size[0], box.height / size[1]);
  const [width, height] = [size[0] * scale, size[1] * scale];
  return <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} style={[s.art, { backgroundColor: colors.inset }, style]}
    onLayout={({ nativeEvent: { layout } }) => setBox(current =>
      current.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height })}>
    {box.width > 0 && <Image accessible={false} source={source}
      style={{ position: 'absolute', width, height, left: (box.width - width) * focus[0], top: (box.height - height) * focus[1] }} />}
  </Animated.View>;
}

export function AccountForm({ wallpaper, title, children }: PropsWithChildren<{ wallpaper: WallpaperName; title: string }>) {
  const { colors, mode } = useLibraryTheme();
  const { width, height } = useResponsiveLayout();
  const wide = width >= 700 && width > height;
  const form = <View style={s.form}>
    <BrandLogo theme={mode} height={40} />
    <Text accessibilityRole="header" style={[s.title, { color: colors.text }]}>{title}</Text>
    {children}
  </View>;
  return <SafeAreaView style={[s.flex, wide && s.split, { backgroundColor: colors.background }]}>
    {wide && <Artwork name={wallpaper} style={s.wideArt} />}
    <FormScrollView style={s.flex} contentContainerStyle={[s.page, wide && s.widePage]}>
      {!wide && <Artwork name={wallpaper} style={{ height: Math.min(420, Math.max(150, height * 0.3)) }} />}
      {form}
    </FormScrollView>
  </SafeAreaView>;
}

export function FormField({ label, secureTextEntry, ...props }: TextInputProps & { label: string }) {
  const { colors } = useLibraryTheme();
  const [revealed, setRevealed] = useState(false);
  return <View style={s.field}>
    <Text style={[libraryType.label, { color: colors.secondary }]}>{label}</Text>
    <View>
      <TextInput {...props} accessibilityLabel={props.accessibilityLabel ?? label} selectionColor={colors.accent}
        secureTextEntry={secureTextEntry && !revealed} placeholderTextColor={colors.muted} underlineColorAndroid="transparent"
        style={[s.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.controlBorder }, secureTextEntry && s.password, props.style]} />
      {secureTextEntry && <Pressable accessibilityRole="button"
        accessibilityLabel={`${revealed ? 'Ocultar' : 'Mostrar'} senha · ${label}`}
        onPointerDown={Platform.OS === 'web' ? event => event.preventDefault() : undefined}
        onPress={() => setRevealed(current => !current)} style={({ pressed }) => [s.eye, pressed && { opacity: 0.65 }]}>
        <Lucide name={revealed ? 'eye-off' : 'eye'} size={19} color={colors.secondary} accessible={false} />
      </Pressable>}
    </View>
  </View>;
}

const s = StyleSheet.create({
  flex: { flex: 1 }, split: { flexDirection: 'row' },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 24, gap: 20 },
  widePage: { justifyContent: 'center', maxWidth: 480, paddingVertical: 24 },
  art: { overflow: 'hidden', borderRadius: 20 }, wideArt: { flex: 1.1, borderRadius: 0 },
  title: { fontSize: 30, lineHeight: 34, letterSpacing: -1, fontWeight: '900' },
  form: { gap: 14, paddingHorizontal: 6 }, field: { gap: 6 },
  input: { minHeight: 50, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, fontSize: 16 },
  password: { paddingEnd: 48 },
  eye: { position: 'absolute', end: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
});
