/** The logo takes the place of the title, so it cannot be tiny. */
export const logoMinimum = { width: 240, height: 40 };
export const logoFits = ({ width, height }: { width: number; height: number }) =>
  width >= logoMinimum.width && height >= logoMinimum.height;

/** Fits the logo in the room of the title without stretching it. */
export function logoBox(aspect: number, room: number, maxHeight: number) {
  const width = Math.min(room, maxHeight * aspect);
  return { width, height: width / aspect };
}
