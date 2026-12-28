import type { ImageSourcePropType, ViewStyle } from 'react-native';

// Recortes sem efeito nenhum. `frame` posiciona a arte dentro do card; a altura passa de 100% para cortar em busto.
export const characters: Record<'shelf' | 'volumes' | 'statistics', { source: ImageSourcePropType; frame: ViewStyle }> = {
  shelf: { source: require('../../assets/cenas/estante.webp'), frame: { right: '-5%', top: '-33%', width: '65%', height: '180%' } },
  volumes: { source: require('../../assets/cenas/volumes.webp'), frame: { right: '1%', top: '5%', width: '52%', height: '108%' } },
  statistics: { source: require('../../assets/cenas/estatisticas.webp'), frame: { right: -1, bottom: -1, height: '95%', aspectRatio: 716 / 566 } },
};

export type Character = keyof typeof characters;
