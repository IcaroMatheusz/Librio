import { contextBridge, ipcRenderer, webUtils } from "electron";

import type {
  DesktopBridge,
  DesktopUpdateStatus,
  LocalBook,
} from "../shared/desktop.js";

const desktopBridge: DesktopBridge = {
  listLocalBooks: () =>
    ipcRenderer.invoke("local-books:list") as Promise<LocalBook[]>,
  addLocalBooks: () =>
    ipcRenderer.invoke("local-books:add") as Promise<LocalBook[]>,
  addLocalBooksFromDirectory: () =>
    ipcRenderer.invoke("local-books:add-directory") as Promise<LocalBook[]>,
  addDroppedBooks: (files) =>
    ipcRenderer.invoke(
      "local-books:add-paths",
      files.map((file) => webUtils.getPathForFile(file)).filter(Boolean),
    ) as Promise<LocalBook[]>,
  relocateLocalBook: (bookId) =>
    ipcRenderer.invoke("local-books:relocate", bookId) as Promise<LocalBook | null>,
  revealLocalBook: (bookId) =>
    ipcRenderer.invoke("local-books:reveal", bookId) as Promise<void>,
  removeLocalBookCover: (bookId) =>
    ipcRenderer.invoke("local-books:remove-cover", bookId) as Promise<void>,
  removeLocalBook: (bookId) =>
    ipcRenderer.invoke("local-books:remove", bookId) as Promise<void>,
  saveLocalBookCover: (bookId, cover) =>
    ipcRenderer.invoke("local-books:save-cover", bookId, cover) as Promise<LocalBook>,
  getLocalBookUrl: (bookId) =>
    `librio-local://book/${encodeURIComponent(bookId)}`,
  setWindowColors: (colors) =>
    ipcRenderer.invoke("window:set-colors", colors) as Promise<void>,
  takeOpenRequest: () =>
    ipcRenderer.invoke("window:take-open-request") as Promise<string | null>,
  onOpenBook: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, bookId: string) =>
      callback(bookId);
    ipcRenderer.on("window:open-book", listener);
    return () => ipcRenderer.removeListener("window:open-book", listener);
  },
  getUpdateStatus: () =>
    ipcRenderer.invoke("desktop-updates:get-status") as Promise<DesktopUpdateStatus>,
  checkForUpdates: () =>
    ipcRenderer.invoke("desktop-updates:check") as Promise<DesktopUpdateStatus>,
  installUpdate: () =>
    ipcRenderer.invoke("desktop-updates:install") as Promise<void>,
  onUpdateStatus: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, status: DesktopUpdateStatus) =>
      callback(status);
    ipcRenderer.on("desktop-updates:status", listener);
    return () => ipcRenderer.removeListener("desktop-updates:status", listener);
  },
};

contextBridge.exposeInMainWorld("librioDesktop", desktopBridge);
