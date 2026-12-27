import type { LocalBook } from "../../shared/desktop";

function getDesktopBridge() {
  const bridge = window.librioDesktop;
  if (!bridge) {
    throw new Error("A biblioteca local está disponível somente no app desktop.");
  }
  return bridge;
}

export function isDesktopApp(): boolean {
  return Boolean(window.librioDesktop);
}

export async function getLocalBooks(): Promise<LocalBook[]> {
  return getDesktopBridge().listLocalBooks();
}

export async function addLocalBooks(): Promise<LocalBook[]> {
  return getDesktopBridge().addLocalBooks();
}

export async function addLocalBooksFromDirectory(): Promise<LocalBook[]> {
  const bridge = getDesktopBridge();
  if (typeof bridge.addLocalBooksFromDirectory !== "function") {
    throw new Error(
      "A integração do app está desatualizada. Atualize o Librio Desktop para importar pastas.",
    );
  }
  return bridge.addLocalBooksFromDirectory();
}

export async function addDroppedBooks(files: File[]): Promise<LocalBook[]> {
  return getDesktopBridge().addDroppedBooks(files);
}

export async function relocateLocalBook(bookId: string): Promise<LocalBook | null> {
  return getDesktopBridge().relocateLocalBook(bookId);
}

export async function revealLocalBook(bookId: string): Promise<void> {
  return getDesktopBridge().revealLocalBook(bookId);
}

export async function removeLocalBookCover(bookId: string): Promise<void> {
  return getDesktopBridge().removeLocalBookCover(bookId);
}

export async function removeLocalBook(bookId: string): Promise<void> {
  return getDesktopBridge().removeLocalBook(bookId);
}

export async function saveLocalBookCover(
  bookId: string,
  cover: Blob,
): Promise<LocalBook> {
  const bridge = getDesktopBridge();
  if (typeof bridge.saveLocalBookCover !== "function") {
    throw new Error(
      "A integração do app está desatualizada. Atualize o Librio Desktop para importar pastas.",
    );
  }
  return bridge.saveLocalBookCover(bookId, new Uint8Array(await cover.arrayBuffer()));
}

export async function getLocalBookFile(bookId: string): Promise<Blob> {
  const response = await fetch(getDesktopBridge().getLocalBookUrl(bookId));
  if (!response.ok) {
    const message = await response.text();
    throw new Error(
      message || `Não foi possível abrir o arquivo local (HTTP ${response.status}).`,
    );
  }
  return response.blob();
}
