import sheet from './assets/encore.png?url';
import { images } from './finish';
export const propSheet = sheet;
const regions = {
  grave: [15, 11, 477, 481],
  yard: [512, 85, 511, 334],
  bouquet: [1066, 42, 436, 451],
  platter: [21, 528, 466, 478],
  claw: [494, 623, 562, 271],
  lantern: [1147, 519, 274, 483],
} as const;

export function prop(
  c: CanvasRenderingContext2D,
  key: keyof typeof regions,
  x: number,
  y: number,
  width: number,
) {
  const [sx, sy, w, h] = regions[key];
  const height = (width * h) / w;
  const img = images.get(sheet);
  if (img?.naturalWidth)
    c.drawImage(img, sx, sy, w, h, x - width / 2, y - height / 2, width, height);
}
