import { Image } from 'react-native';

// Geradas por design/logo/aplicar.cjs na altura de 44 pontos.
const art = {
  dark: require('../../assets/librio-logo-dark.png'),
  light: require('../../assets/librio-logo-light.png'),
};
const ratio = 162 / 44;

/** Logo completa. Sobre ilustrações escuras, use sempre a versão `dark`. */
export function BrandLogo({ theme, height }: { theme: keyof typeof art; height: number }) {
  return <Image source={art[theme]} accessible accessibilityRole="image" accessibilityLabel="Librio"
    resizeMode="contain" style={{ height, width: height * ratio }} />;
}
