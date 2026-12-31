import { useEffect, useState } from "react";
import { bannerFits, bannerMinimum, bannerScale } from "@shared/bannerFraming";

/**
 * Capas de coleções e banners escolhidos pelo leitor. Só a referência
 * "art:<id>" entra na organização; a imagem fica em um banco próprio.
 */
const PREFIX = "art:";
const urls = new Map<string, Promise<string | undefined>>();

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open("librio-art", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveArt(image: Blob, maxSide: number): Promise<string> {
  return store(image, (width, height) => Math.min(1, maxSide / Math.max(width, height)));
}

/** Recusa imagens que ficariam esticadas no card "Continuar lendo" ou no topo da obra. */
export async function saveBanner(image: Blob): Promise<string> {
  return store(image, (width, height) => {
    if (!bannerFits(width, height)) {
      throw new Error(
        `Esta imagem tem ${width} × ${height} px e ficaria sem nitidez. Escolha uma com pelo menos ${bannerMinimum.width} × ${bannerMinimum.height} px.`,
      );
    }
    return bannerScale(width, height, 2600);
  });
}

/** A logo aparece no lugar do título, então não pode ser minúscula. */
export async function saveLogo(image: Blob): Promise<string> {
  return store(image, (width, height) => {
    if (width < 240 || height < 40) throw new Error(`Esta logo tem ${width} × ${height} px. Escolha uma com pelo menos 240 × 40 px.`);
    return Math.min(1, 1400 / Math.max(width, height));
  });
}

async function store(image: Blob, scaleFor: (width: number, height: number) => number): Promise<string> {
  if (!image.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (image.size > 25 * 1024 * 1024) throw new Error("Escolha uma imagem de até 25 MB.");
  const bitmap = await createImageBitmap(image).catch(() => {
    throw new Error("Não foi possível ler esta imagem.");
  });
  let scale: number;
  try {
    scale = scaleFor(bitmap.width, bitmap.height);
  } catch (error) {
    bitmap.close();
    throw error;
  }
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  );
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.88 });

  const id = crypto.randomUUID();
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("images", "readwrite");
    transaction.objectStore("images").put(blob, id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  }).finally(() => db.close());
  return PREFIX + id;
}

function resolveArt(reference: string): Promise<string | undefined> {
  let url = urls.get(reference);
  if (!url) {
    url = database().then(
      (db) =>
        new Promise<string | undefined>((resolve, reject) => {
          const request = db
            .transaction("images", "readonly")
            .objectStore("images")
            .get(reference.slice(PREFIX.length));
          request.onsuccess = () =>
            resolve(request.result instanceof Blob ? URL.createObjectURL(request.result) : undefined);
          request.onerror = () => reject(request.error);
          request.transaction!.oncomplete = () => db.close();
        }),
    );
    urls.set(reference, url);
    url.catch(() => urls.delete(reference));
  }
  return url;
}

export function useArt(source: string | undefined): string | undefined {
  const [resolved, setResolved] = useState<{ source: string; url?: string }>();
  const isReference = source?.startsWith(PREFIX);
  useEffect(() => {
    if (!source || !isReference) return;
    let active = true;
    void resolveArt(source)
      .catch(() => undefined)
      .then((url) => {
        if (active) setResolved({ source, url });
      });
    return () => {
      active = false;
    };
  }, [isReference, source]);
  if (!isReference) return source;
  return resolved?.source === source ? resolved?.url : undefined;
}
