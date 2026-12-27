import { bannerFrame, type BannerFrame } from "@shared/bannerFraming";

import { useArt } from "../../shelf/art";

/** Banner com o enquadramento escolhido (mesma geometria do app mobile). */
export function BannerImage({ source, frame, className = "" }: { source: string; frame?: BannerFrame; className?: string }) {
  const url = useArt(source);
  const { x, y, zoom } = bannerFrame(frame);
  if (!url) return null;
  const origin = `${x * 100}% ${y * 100}%`;
  return (
    <img
      src={url}
      alt=""
      className={`size-full object-cover ${className}`}
      style={{ objectPosition: origin, transformOrigin: origin, transform: `scale(${zoom})` }}
    />
  );
}
