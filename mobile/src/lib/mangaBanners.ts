// Banners de mangá do AniList. Só o título que o leitor confirma na busca é enviado.
const endpoint = 'https://graphql.anilist.co';
const query = 'query($search:String){Page(perPage:12){media(search:$search,type:MANGA,isAdult:false){id title{romaji english} bannerImage siteUrl}}}';

export type MangaBanner = { id: number; title: string; image: string; page: string };

/** Tira do nome do arquivo o que atrapalha a busca: volume, capítulo e textos entre colchetes. */
export function mangaSearchTitle(title: string) {
  const cleaned = title.replace(/[[(][^\])]*[\])]/g, ' ')
    .replace(/\s*[-–:]?\s*(?:\bvol(?:ume)?\.?|\bv|\bcap(?:[ií]tulo)?\.?|\bch(?:apter)?\.?|#)\s*\d+.*$/i, '')
    .replace(/\s+/g, ' ').trim();
  return (cleaned || title.trim()).slice(0, 120);
}

export function parseMangaBanners(value: unknown): MangaBanner[] {
  const media = (value as { data?: { Page?: { media?: unknown } } } | null)?.data?.Page?.media;
  if (!Array.isArray(media)) throw new Error('Resposta inválida do AniList.');
  return media.flatMap((item) => {
    const image = item?.bannerImage;
    const title = item?.title?.english || item?.title?.romaji;
    if (!Number.isInteger(item?.id) || typeof title !== 'string' || typeof image !== 'string') return [];
    if (!/^https:\/\/s4\.anilist\.co\/file\/[\w./-]+$/.test(image)) return [];
    return [{ id: item.id, title, image, page: 'https://anilist.co/manga/' + item.id }];
  });
}

export async function searchMangaBanners(title: string, signal: AbortSignal): Promise<MangaBanner[]> {
  const search = title.trim().slice(0, 120);
  if (search.length < 2) return [];
  const response = await fetch(endpoint, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables: { search } }),
  }).catch(() => { throw new Error('Não foi possível consultar o AniList. Confira sua conexão.'); });
  if (response.status === 429) throw new Error('O AniList está ocupado. Tente de novo em um minuto.');
  if (response.status === 404) return [];
  if (!response.ok) throw new Error('O AniList está indisponível agora.');
  return parseMangaBanners(await response.json());
}
