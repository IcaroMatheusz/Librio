import { toByteArray } from 'base64-js';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { newLibraryId } from './organization';

const limit = 25 * 1024 * 1024;

function newImage(extension: string) {
  const folder = new Directory(Paths.document, 'librio-notebook');
  folder.create({ intermediates: true, idempotent: true });
  return new File(folder, newLibraryId() + '.' + extension);
}
const extensionOf = (name: string) => {
  const extension = name.split(/[?#]/)[0].split('.').pop()?.toLowerCase();
  return extension && /^(png|jpe?g|webp|gif|avif)$/.test(extension) ? extension : undefined;
};

/** Guarda uma cópia própria: a página do leitor some do cache quando a obra fecha. */
export async function keepImage(uri: string) {
  const target = newImage(extensionOf(uri) ?? 'jpg');
  await new File(uri).copy(target);
  return target.uri;
}

export async function keepImageData(data: string) {
  const [, type, body] = data.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/) ?? [];
  if (!body) throw new Error('Imagem indisponível.');
  const target = newImage(type === 'jpeg' ? 'jpg' : type);
  await target.write(toByteArray(body));
  return target.uri;
}

/** Imagem escolhida no aparelho; sem escolha, undefined. */
export async function pickImage(): Promise<{ uri: string; name: string } | undefined> {
  const picked = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
  if (picked.canceled) return undefined;
  const asset = picked.assets[0];
  const extension = extensionOf(asset.name);
  if (!extension || (asset.size ?? 0) > limit) throw new Error('Selecione uma imagem compatível de até 25 MB.');
  const target = newImage(extension);
  await new File(asset.uri).copy(target);
  return { uri: target.uri, name: asset.name.replace(/\.[^.]+$/, '') };
}

export function discardImage(uri: string | undefined) {
  if (!uri?.includes('/librio-notebook/')) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch { /* Um arquivo que sobra não atrapalha a leitura. */ }
}
