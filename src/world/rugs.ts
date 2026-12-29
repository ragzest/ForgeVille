import { BufferGeometry, Shape, ShapeGeometry } from "three";
import type { ZoneId } from "./layout.ts";

/**
 * Colour-blocked, rounded rugs laid on the pale floor (style guide v2). The
 * desk rug takes the floor's accent; the others (`accent` as colour) carry the zone colours.
 * Zones whose furniture brings its own rug (reception, the meeting table)
 * and the window strip stay bare floor.
 */
/** `color` is a hex colour, `accent` for the floor's own, or `streaked` for the streaked grey carpet of photo 1. Big rugs deepen more, so they read as rich rather than loud. */
export const ZONE_RUG: Readonly<
  Partial<Record<ZoneId, { color: string; radius: number; depth: number }>>
> = {
  desks: { color: "streaked", radius: 0.15, depth: 0 },
  qa: { color: "#3f8c8a", radius: 0.15, depth: 0.55 },
  board: { color: "#c8692f", radius: 0.15, depth: 0.7 },
  status: { color: "#1f2c48", radius: 0.15, depth: 0 },
};

/** Border round each rug in the full colour, metres; the field inside is the colour deepened by `depth`. */
export const RUG_BORDER = 0.07;

/** Mixes a colour toward the dark shell by `t` (0 keeps it, 1 is the shell). */
export function deepen(hex: string, t: number): string {
  const n = (h: string, i: number) =>
    parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const shell = "#17181c";
  return (
    "#" +
    [0, 1, 2]
      .map((i) =>
        Math.round(n(hex, i) * (1 - t) + n(shell, i) * t)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

const cache = new Map<string, BufferGeometry>();

/**
 * A flat rounded rectangle centred on the origin in the x/z plane, facing up,
 * with UVs from 0 to 1 across it so a carpet material sized to it keeps its pile scale.
 */
export function roundedRug(
  width: number,
  depth: number,
  radius: number,
): BufferGeometry {
  const r = Math.min(radius, width / 2, depth / 2);
  const key = `${width.toFixed(3)}|${depth.toFixed(3)}|${r.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const [w, d] = [width / 2, depth / 2];
  const shape = new Shape();
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  const geometry = new ShapeGeometry(shape, 6);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (pos && uv) {
    for (let i = 0; i < pos.count; i++)
      uv.setXY(i, pos.getX(i) / width + 0.5, pos.getY(i) / depth + 0.5);
  }
  // Shape space is x/y; lay it on the floor facing up.
  geometry.rotateX(-Math.PI / 2);
  cache.set(key, geometry);
  return geometry;
}
