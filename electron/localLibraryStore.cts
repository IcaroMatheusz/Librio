import { randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";

import type { LocalBook, LocalBookFileType } from "../shared/desktop.js";

interface StoredLocalBook {
  id: string;
  title: string;
  author: string;
  file_type: LocalBookFileType;
  file_size: number;
  added_at: string;
  file_path: string;
  folder?: string;
}

const BOOKS_FILE_NAME = "local-books.json";
const LOCAL_COVERS_DIRECTORY = "local-book-covers";
const MAX_LOCAL_COVER_SIZE = 10 * 1024 * 1024;

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

function isSupportedFileType(value: string): value is LocalBookFileType {
  return value === "pdf" || value === "epub" || value === "cbr" || value === "cbz";
}

function isStoredLocalBook(value: unknown): value is StoredLocalBook {
  if (typeof value !== "object" || value === null) return false;
  const book = value as Record<string, unknown>;

  return (
    typeof book.id === "string" &&
    typeof book.title === "string" &&
    typeof book.author === "string" &&
    typeof book.file_type === "string" &&
    isSupportedFileType(book.file_type) &&
    typeof book.file_size === "number" &&
    Number.isFinite(book.file_size) &&
    typeof book.added_at === "string" &&
    typeof book.file_path === "string" &&
    (book.folder === undefined || typeof book.folder === "string")
  );
}

async function readBooks(userDataPath: string): Promise<StoredLocalBook[]> {
  const booksPath = join(userDataPath, BOOKS_FILE_NAME);
  let contents: string;

  try {
    contents = await readFile(booksPath, "utf8");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return [];
    throw new Error(
      `Não foi possível ler a biblioteca local: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error("O catálogo local está corrompido e não pôde ser carregado.");
  }

  if (!Array.isArray(parsed) || !parsed.every(isStoredLocalBook)) {
    throw new Error("O catálogo local contém dados inválidos.");
  }

  return parsed;
}

async function writeBooks(
  userDataPath: string,
  books: StoredLocalBook[],
): Promise<void> {
  const booksPath = join(userDataPath, BOOKS_FILE_NAME);
  const temporaryPath = `${booksPath}.${randomUUID()}.tmp`;

  try {
    await writeFile(temporaryPath, JSON.stringify(books, null, 2), {
      encoding: "utf8",
      flag: "wx",
    });
    await rename(temporaryPath, booksPath);
  } catch (error) {
    throw new Error(
      `Não foi possível salvar a biblioteca local: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }
}

async function isAvailable(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") return false;
    throw new Error(
      `Não foi possível verificar um arquivo local: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }
}

function getLocalBookCoverPath(userDataPath: string, bookId: string): string {
  return join(userDataPath, LOCAL_COVERS_DIRECTORY, `${bookId}.jpg`);
}

async function toLocalBook(
  userDataPath: string,
  book: StoredLocalBook,
  available: boolean,
): Promise<LocalBook> {
  const coverPath = getLocalBookCoverPath(userDataPath, book.id);
  let coverUrl: string | null = null;
  try {
    const coverStat = await stat(coverPath);
    if (coverStat.isFile()) {
      coverUrl = `librio-local://cover/${book.id}?v=${coverStat.mtimeMs}`;
    }
  } catch (error) {
    if (!isNodeError(error) || error.code !== "ENOENT") {
      throw new Error(
        `Não foi possível carregar a capa local de “${book.title}”: ${error instanceof Error ? error.message : "erro desconhecido"}`,
      );
    }
  }

  return {
    id: book.id,
    title: book.title,
    author: book.author,
    cover_url: coverUrl,
    file_type: book.file_type,
    file_size: book.file_size,
    added_at: book.added_at,
    available,
    ...(book.folder ? { folder: book.folder } : {}),
  };
}

export async function listLocalBooks(
  userDataPath: string,
): Promise<LocalBook[]> {
  const books = await readBooks(userDataPath);
  return Promise.all(
    books.map(async (book) =>
      toLocalBook(userDataPath, book, await isAvailable(book.file_path)),
    ),
  );
}

export async function addLocalBooks(
  userDataPath: string,
  selectedPaths: string[],
  fromDirectory = false,
): Promise<LocalBook[]> {
  const books = await readBooks(userDataPath);
  const knownPaths = new Set(
    books.map((book) => resolve(book.file_path).toLocaleLowerCase()),
  );
  const addedBooks: StoredLocalBook[] = [];

  for (const selectedPath of selectedPaths) {
    const filePath = resolve(selectedPath);
    const fileType = extname(filePath).slice(1).toLowerCase();
    if (!isSupportedFileType(fileType)) {
      throw new Error(`Formato de arquivo não suportado: ${basename(filePath)}.`);
    }

    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      throw new Error(`${basename(filePath)} não é um arquivo válido.`);
    }

    const normalizedPath = filePath.toLocaleLowerCase();
    if (knownPaths.has(normalizedPath)) continue;
    knownPaths.add(normalizedPath);

    const extension = extname(filePath);
    const title = basename(filePath, extension).trim();
    if (!title) {
      throw new Error(`Não foi possível obter o título de ${basename(filePath)}.`);
    }

    addedBooks.push({
      id: randomUUID(),
      title,
      author: "Autor desconhecido",
      file_type: fileType,
      file_size: fileStat.size,
      added_at: new Date().toISOString(),
      file_path: filePath,
      ...(fromDirectory ? { folder: basename(dirname(filePath)) } : {}),
    });
  }

  if (addedBooks.length > 0) {
    await writeBooks(userDataPath, [...books, ...addedBooks]);
  }

  return Promise.all(
    addedBooks.map((book) => toLocalBook(userDataPath, book, true)),
  );
}

async function findSupportedFiles(directoryPath: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    throw new Error(
      `Não foi possível ler a pasta "${directoryPath}": ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }

  const files: string[] = [];
  entries.sort((left, right) =>
    left.name.localeCompare(right.name, "pt-BR", {
      numeric: true,
      sensitivity: "base",
    }),
  );

  for (const entry of entries) {
    const entryPath = join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findSupportedFiles(entryPath)));
      continue;
    }
    if (entry.isFile() && isSupportedFileType(extname(entry.name).slice(1).toLowerCase())) {
      files.push(entryPath);
    }
  }

  return files;
}

export async function addLocalBooksFromDirectory(
  userDataPath: string,
  directoryPath: string,
): Promise<LocalBook[]> {
  const resolvedDirectory = resolve(directoryPath);
  let directoryStat;
  try {
    directoryStat = await stat(resolvedDirectory);
  } catch (error) {
    throw new Error(
      `Não foi possível acessar a pasta selecionada: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }
  if (!directoryStat.isDirectory()) {
    throw new Error("O local selecionado não é uma pasta.");
  }

  const selectedPaths = await findSupportedFiles(resolvedDirectory);
  if (selectedPaths.length === 0) {
    throw new Error("Não foram encontrados arquivos PDF, EPUB, CBR ou CBZ nesta pasta.");
  }
  return addLocalBooks(userDataPath, selectedPaths, true);
}

/** Aceita arquivos e pastas misturados e ignora formatos que o Librio não lê. */
export async function addLocalBookPaths(
  userDataPath: string,
  paths: string[],
): Promise<LocalBook[]> {
  const files: string[] = [];
  const added: LocalBook[] = [];
  for (const path of paths) {
    const pathStat = await stat(resolve(path));
    if (pathStat.isDirectory()) {
      added.push(...(await addLocalBooksFromDirectory(userDataPath, path)));
    } else if (isSupportedFileType(extname(path).slice(1).toLowerCase())) {
      files.push(path);
    }
  }
  if (files.length === 0 && added.length === 0 && paths.length > 0) {
    const allDirectories = (
      await Promise.all(paths.map(async (path) => (await stat(resolve(path))).isDirectory()))
    ).every(Boolean);
    if (!allDirectories) throw new Error("O Librio lê arquivos PDF, EPUB, CBR e CBZ.");
  }
  return [...added, ...(await addLocalBooks(userDataPath, files))];
}

export async function findLocalBookByPath(
  userDataPath: string,
  filePath: string,
): Promise<string | null> {
  const target = resolve(filePath).toLocaleLowerCase();
  const book = (await readBooks(userDataPath)).find(
    (item) => resolve(item.file_path).toLocaleLowerCase() === target,
  );
  return book?.id ?? null;
}

export async function relocateLocalBook(
  userDataPath: string,
  bookId: string,
  filePath: string,
): Promise<LocalBook> {
  const books = await readBooks(userDataPath);
  const book = books.find((item) => item.id === bookId);
  if (!book) throw new Error("Esta obra não existe na biblioteca local.");
  const resolvedPath = resolve(filePath);
  const fileType = extname(resolvedPath).slice(1).toLowerCase();
  if (fileType !== book.file_type) {
    throw new Error(`Escolha um arquivo .${book.file_type} para reconectar esta obra.`);
  }
  if (
    books.some(
      (item) =>
        item.id !== bookId &&
        resolve(item.file_path).toLocaleLowerCase() === resolvedPath.toLocaleLowerCase(),
    )
  ) {
    throw new Error("Este arquivo já pertence a outra obra do acervo.");
  }
  const fileStat = await stat(resolvedPath);
  if (!fileStat.isFile()) throw new Error("O caminho escolhido não é um arquivo.");
  const updated = { ...book, file_path: resolvedPath, file_size: fileStat.size };
  await writeBooks(
    userDataPath,
    books.map((item) => (item.id === bookId ? updated : item)),
  );
  return toLocalBook(userDataPath, updated, true);
}

export async function removeLocalBookCover(
  userDataPath: string,
  bookId: string,
): Promise<void> {
  await rm(getLocalBookCoverPath(userDataPath, bookId), { force: true });
}

export async function saveLocalBookCover(
  userDataPath: string,
  bookId: string,
  cover: Uint8Array,
): Promise<LocalBook> {
  const books = await readBooks(userDataPath);
  const book = books.find((item) => item.id === bookId);
  if (!book) throw new Error("Esta obra não existe na biblioteca local.");
  if (
    cover.byteLength < 3 ||
    cover.byteLength > MAX_LOCAL_COVER_SIZE ||
    cover[0] !== 0xff ||
    cover[1] !== 0xd8 ||
    cover[2] !== 0xff
  ) {
    throw new Error("A capa local precisa ser uma imagem JPEG de até 10 MB.");
  }

  const coversDirectory = join(userDataPath, LOCAL_COVERS_DIRECTORY);
  const coverPath = getLocalBookCoverPath(userDataPath, bookId);
  const temporaryPath = `${coverPath}.${randomUUID()}.tmp`;
  try {
    await mkdir(coversDirectory, { recursive: true });
    await writeFile(temporaryPath, cover, { flag: "wx" });
    await rename(temporaryPath, coverPath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw new Error(
      `Não foi possível salvar a capa local: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }

  const updatedBook = (await listLocalBooks(userDataPath)).find(
    (item) => item.id === bookId,
  );
  if (!updatedBook) {
    throw new Error("Não foi possível recarregar a obra local após salvar a capa.");
  }
  return updatedBook;
}

export async function removeLocalBook(
  userDataPath: string,
  bookId: string,
): Promise<void> {
  const books = await readBooks(userDataPath);
  const remainingBooks = books.filter((book) => book.id !== bookId);
  if (remainingBooks.length === books.length) {
    throw new Error("Esta obra não existe na biblioteca local.");
  }
  await writeBooks(userDataPath, remainingBooks);
  await rm(getLocalBookCoverPath(userDataPath, bookId), { force: true });
}

export async function getLocalBookPath(
  userDataPath: string,
  bookId: string,
): Promise<string> {
  const books = await readBooks(userDataPath);
  const book = books.find((item) => item.id === bookId);
  if (!book) throw new Error("Esta obra não existe na biblioteca local.");

  try {
    const fileStat = await stat(book.file_path);
    if (!fileStat.isFile()) throw new Error("O caminho salvo não é um arquivo.");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      throw new Error(
        `O arquivo “${book.title}” não foi encontrado no local onde foi adicionado.`,
      );
    }
    if (error instanceof Error && error.message.startsWith("O caminho salvo")) {
      throw error;
    }
    throw new Error(
      `Não foi possível abrir “${book.title}”: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }

  return book.file_path;
}

export async function getLocalBookCoverPathForBook(
  userDataPath: string,
  bookId: string,
): Promise<string> {
  const books = await readBooks(userDataPath);
  if (!books.some((item) => item.id === bookId)) {
    throw new Error("Esta obra não existe na biblioteca local.");
  }

  const coverPath = getLocalBookCoverPath(userDataPath, bookId);
  try {
    const coverStat = await stat(coverPath);
    if (!coverStat.isFile()) throw new Error("A capa local não é um arquivo.");
  } catch (error) {
    if (isNodeError(error) && error.code === "ENOENT") {
      throw new Error("Esta obra ainda não possui uma capa local.");
    }
    throw new Error(
      `Não foi possível abrir a capa local: ${error instanceof Error ? error.message : "erro desconhecido"}`,
    );
  }

  return coverPath;
}
