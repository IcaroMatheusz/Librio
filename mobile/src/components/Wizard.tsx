// Gerado por design/logo/aplicar-expressoes.cjs. Não edite à mão.
/* eslint-disable @typescript-eslint/no-require-imports -- O Metro resolve as imagens pelo require. */
import { Image } from 'react-native';
import { useLibraryTheme } from '../design/libraryTheme';

const art = {
  neutral: { dark: require('../../assets/wizard/neutral-dark.png'), light: require('../../assets/wizard/neutral-light.png') },
  reading: { dark: require('../../assets/wizard/reading-dark.png'), light: require('../../assets/wizard/reading-light.png') },
  winking: { dark: require('../../assets/wizard/winking-dark.png'), light: require('../../assets/wizard/winking-light.png') },
  confused: { dark: require('../../assets/wizard/confused-dark.png'), light: require('../../assets/wizard/confused-light.png') },
  angry: { dark: require('../../assets/wizard/angry-dark.png'), light: require('../../assets/wizard/angry-light.png') },
  sad: { dark: require('../../assets/wizard/sad-dark.png'), light: require('../../assets/wizard/sad-light.png') },
  sleeping: { dark: require('../../assets/wizard/sleeping-dark.png'), light: require('../../assets/wizard/sleeping-light.png') },
};

export type WizardMood = keyof typeof art;

/** O mago como personagem. Decorativo: o texto ao lado precisa dizer o mesmo. */
export function Wizard({ mood, size = 120 }: { mood: WizardMood; size?: number }) {
  const { mode } = useLibraryTheme();
  return <Image source={art[mood][mode]} accessible={false} accessibilityElementsHidden importantForAccessibility="no"
    resizeMode="contain" style={{ width: size, height: size * 296 / 280 }} />;
}
