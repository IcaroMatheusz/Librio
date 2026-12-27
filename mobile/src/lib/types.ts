import type { Editorial } from './organization';

export type Book = {
  id: string; user_id: string; title: string; author: string; description: string | null;
  cover_url: string | null; file_path: string; file_type: string; file_size: number; created_at: string;
};

export const supportedFormats = ['pdf', 'epub', 'cbr', 'cbz'] as const;
export type ReadingFormat = (typeof supportedFormats)[number];
export type LocalBook = {
  uri: string;
  catalogId?: string;
  metadata?: Editorial;
  metadataRevision?: number;
  name: string;
  size: number;
  format: ReadingFormat;
  sourceUri?: string;
  category?: string;
  folder?: { uri: string; name: string };
  customCover?: string;
  offlineCover?: string;
  title?: string;
  author?: string;
  cloud?: { id: string; userId: string; downloaded?: boolean };
  copyRemoved?: boolean;
  lastModified?: number;
  mimeType?: string;
  removed?: boolean;
};

export function getReadingFormat(value: string | undefined) {
  return supportedFormats.find((format) => format === value?.toLowerCase());
}

export type ShelfVolume = {
  id: string; title: string; author: string; created_at?: string;
  chapters: { book_id: string; chapter_number: number; title: string }[];
};
