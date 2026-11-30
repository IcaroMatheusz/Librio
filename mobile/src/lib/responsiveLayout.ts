export function responsiveLayout(width: number, height: number) {
  const isTablet = width >= 600;
  const isLargeTablet = width >= 840;
  const contentPadding = isLargeTablet ? 28 : isTablet ? 24 : width < 360 ? 14 : 18;
  const cardGap = isTablet ? 16 : 12;
  const maxContentWidth = isLargeTablet ? 1240 : isTablet ? 920 : 540;
  const contentWidth = Math.max(1, Math.min(width, maxContentWidth) - 2 * contentPadding);
  const columns = isTablet ? Math.max(3, Math.min(6, Math.floor((contentWidth + cardGap) / 180))) : contentWidth < 286 ? 1 : contentWidth >= 384 ? 3 : 2;
  const cardWidth = (contentWidth - (columns - 1) * cardGap) / columns;
  return { width, height, isTablet, isLargeTablet, contentPadding, cardGap, maxContentWidth, contentWidth, columns, cardWidth };
}
