import type { BoxGeometry } from 'three';

/** Metres per facade texture repeat: one window bay wide, one storey tall. */
export const BAY = 3;
export const STOREY = 3.5;

/** Box UVs in metres of facade, so every tower shows windows at the same scale. Roofs get plain wall. */
export function facadeUvs(box: BoxGeometry, w: number, h: number, d: number): void {
  const uv = box.getAttribute('uv');
  // BoxGeometry faces, 4 vertices each: +x, -x, +y, -y, +z, -z.
  const sizes: [number, number][] = [
    [d / BAY, h / STOREY],
    [d / BAY, h / STOREY],
    [0, 0],
    [0, 0],
    [w / BAY, h / STOREY],
    [w / BAY, h / STOREY],
  ];
  sizes.forEach(([su, sv], face) => {
    for (let k = 0; k < 4; k++) {
      const i = face * 4 + k;
      uv.setXY(i, su === 0 ? 0.02 : uv.getX(i) * su, sv === 0 ? 0.02 : uv.getY(i) * sv);
    }
  });
}
