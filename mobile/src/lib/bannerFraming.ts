export type BannerFrame = { x: number; y: number; zoom: number };
export const defaultBannerFrame: BannerFrame = { x: 0.5, y: 0.5, zoom: 1 };
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function bannerFrame(value?: Partial<BannerFrame>): BannerFrame {
  return {
    x: clamp(Number.isFinite(value?.x) ? Number(value?.x) : 0.5, 0, 1),
    y: clamp(Number.isFinite(value?.y) ? Number(value?.y) : 0.5, 0, 1),
    zoom: clamp(Number.isFinite(value?.zoom) ? Number(value?.zoom) : 1, 1, 2.6),
  };
}

export function bannerGeometry(width: number, height: number, imageWidth: number, imageHeight: number, input?: BannerFrame) {
  if (Math.min(width, height, imageWidth, imageHeight) <= 0) return undefined;
  const frame = bannerFrame(input);
  const scale = Math.max(width / imageWidth, height / imageHeight) * frame.zoom;
  const artWidth = Math.max(width, imageWidth * scale);
  const artHeight = Math.max(height, imageHeight * scale);
  return { width: artWidth, height: artHeight, left: -(artWidth - width) * frame.x, top: -(artHeight - height) * frame.y };
}
