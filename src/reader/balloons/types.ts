/** Posição de um balão, em frações da página. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Balão pronto para crescer: o recorte ocupa exatamente a área da posição. */
export interface Balloon extends Box {
  /** Posição original, sem a margem do recorte. */
  box: Box;
  picture: ImageBitmap;
  /** Faixa borrada em volta do balão, em frações da página. Pode passar das bordas dela. */
  halo?: Halo;
}

/** A página borrada em volta do balão, para o destaque Desfoque. */
export interface Halo extends Box {
  picture: ImageBitmap;
}

export interface FindRequest {
  id: number;
  page: ImageBitmap;
  rtl: boolean;
  /** Balões já corrigidos à mão: só precisam ser recortados. */
  boxes?: Box[];
  /** Procura os quadros pelas calhas, em vez dos balões. */
  panels?: boolean;
}

export type FindReply = { id: number; balloons: Balloon[] } | { id: number; error: string };
