/**
 * Implementa, sobre IndexedDB, a parte do AsyncStorage usada pela lógica de
 * acervo compartilhada com o app mobile (alias em vite.config.ts).
 */
const DATABASE = "librio-shelf";
const STORE = "entries";

let connection: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      request.result.onclose = () => {
        connection = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    connection = null;
    throw error;
  });
  return connection;
}

async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | IDBRequest<T>[],
): Promise<T[]> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, mode);
    const requests = [work(transaction.objectStore(STORE))].flat();
    transaction.oncomplete = () => resolve(requests.map(({ result }) => result));
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

const text = (value: unknown) => (typeof value === "string" ? value : null);

const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return text((await run("readonly", (store) => store.get(key)))[0]);
  },
  async setItem(key: string, value: string): Promise<void> {
    await run("readwrite", (store) => store.put(value, key));
  },
  async removeItem(key: string): Promise<void> {
    await run<undefined>("readwrite", (store) => store.delete(key));
  },
  async multiGet(keys: string[]): Promise<[string, string | null][]> {
    if (keys.length === 0) return [];
    const values = await run("readonly", (store) => keys.map((key) => store.get(key)));
    return keys.map((key, index) => [key, text(values[index])]);
  },
  async multiSet(pairs: [string, string][]): Promise<void> {
    if (pairs.length === 0) return;
    await run("readwrite", (store) => pairs.map(([key, value]) => store.put(value, key)));
  },
  async getAllKeys(): Promise<string[]> {
    const [keys] = await run("readonly", (store) => store.getAllKeys());
    return keys.map(String);
  },
};

export default AsyncStorage;
