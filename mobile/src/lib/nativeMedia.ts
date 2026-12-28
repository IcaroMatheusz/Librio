import { requireOptionalNativeModule } from 'expo';

type MediaModule = {
  openPdfPages?: (id: string, input: string) => Promise<number>;
  exportPdfPage?: (id: string, page: number, output: string) => Promise<void>;
  closePdfPages?: (id: string) => void;
  comicAspectRatio?: (input: string) => Promise<number>;
  openExternalPdf?: (token: string, target: string) => Promise<string>;
  copyDocument?: (uri: string, target: string) => Promise<void>;
  contextMenuHaptic?: () => void;
  extractComic?: (input: string, destination: string, coverOnly: boolean, jobId: string) => Promise<{ name: string; uri: string; aspectRatio: number }[]>;
  cancelComic?: (jobId: string) => void;
  readComicMetadata?: (input: string) => Promise<string | null>;
  renderPdfCover: (input: string, destination: string) => Promise<void>;
};

export const nativeMedia = requireOptionalNativeModule<MediaModule>('LibrioMedia');
