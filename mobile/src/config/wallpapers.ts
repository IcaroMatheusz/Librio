import type { ImageSourcePropType } from 'react-native';

/** `size` is the file's width and height; `focus` (0–1) is the point that stays in view when the art is cropped. */
export type Wallpaper = { source: ImageSourcePropType; size: [number, number]; focus: [number, number] };

// Site e desktop usam outras artes: cada versão tem as suas.
export const wallpapers = {
  login: { source: require('../../assets/login-zatanna.webp'), size: [735, 606], focus: [0.5, 0.45] },
  register: { source: require('../../assets/cadastro-fullmetal.webp'), size: [1000, 1357], focus: [0.5, 0.38] },
  recovery: { source: require('../../../src/assets/mobile/hellboy_wallpaper.jpg'), size: [1080, 1434], focus: [0.5, 0.3] },
} satisfies Record<string, Wallpaper>;

export type WallpaperName = keyof typeof wallpapers;
