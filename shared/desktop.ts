export type LocalBookFileType = "pdf" | "epub" | "cbr" | "cbz";

export interface LocalBook {
  id: string;
  title: string;
  author: string;
  cover_url: string | null;
  file_type: LocalBookFileType;
  file_size: number;
  added_at: string;
  available: boolean;
  /** Nome da pasta de origem, quando a obra veio de uma importação de pasta. */
  folder?: string;
}

export type DesktopUpdateStatusName =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "downloading"
  | "downloaded"
  | "error"
  | "unsupported";

export interface DesktopUpdateStatus {
  status: DesktopUpdateStatusName;
  currentVersion: string;
  nextVersion?: string;
  percent?: number;
  message?: string;
}

export interface WindowColors {
  color: string;
  symbolColor: string;
}

export interface DesktopBridge {
  listLocalBooks(): Promise<LocalBook[]>;
  addLocalBooks(): Promise<LocalBook[]>;
  addLocalBooksFromDirectory(): Promise<LocalBook[]>;
  /** Adiciona arquivos ou pastas soltos sobre a janela. */
  addDroppedBooks(files: File[]): Promise<LocalBook[]>;
  removeLocalBook(bookId: string): Promise<void>;
  /** Reaponta uma obra cujo arquivo foi movido. Retorna null se cancelado. */
  relocateLocalBook(bookId: string): Promise<LocalBook | null>;
  revealLocalBook(bookId: string): Promise<void>;
  removeLocalBookCover(bookId: string): Promise<void>;
  saveLocalBookCover(bookId: string, cover: Uint8Array): Promise<LocalBook>;
  getLocalBookUrl(bookId: string): string;
  setWindowColors(colors: WindowColors): Promise<void>;
  /** Obra pedida pelo sistema ("Abrir com" ou duplo clique) antes de a interface carregar. */
  takeOpenRequest(): Promise<string | null>;
  onOpenBook(callback: (bookId: string) => void): () => void;
  getUpdateStatus(): Promise<DesktopUpdateStatus>;
  checkForUpdates(): Promise<DesktopUpdateStatus>;
  installUpdate(): Promise<void>;
  onUpdateStatus(
    callback: (status: DesktopUpdateStatus) => void,
  ): () => void;
}
