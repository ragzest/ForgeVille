import { Shape, ShapeGeometry } from 'three';

export interface ColorRug {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  /** Corner radius; half the shorter side makes a pill, and a square with it a circle. */
  readonly radius: number;
  readonly color: string;
  /** Rugs laid on top of another rug sit a little higher. */
  readonly layer: number;
  /** Optional thin border colour round the edge. */
  readonly border?: string;
}

const geometryCache = new Map<string, ShapeGeometry>();

/** A flat rounded rectangle in the x-y plane, centred on the origin. */
export function roundedRect(width: number, depth: number, radius: number): ShapeGeometry {
  const r = Math.min(radius, width / 2, depth / 2);
  const key = `${String(width)}|${String(depth)}|${String(r)}`;
  let geometry = geometryCache.get(key);
  if (!geometry) {
    const w = width / 2;
    const d = depth / 2;
    const s = new Shape();
    s.moveTo(-w + r, -d);
    s.lineTo(w - r, -d);
    s.absarc(w - r, -d + r, r, -Math.PI / 2, 0, false);
    s.lineTo(w, d - r);
    s.absarc(w - r, d - r, r, 0, Math.PI / 2, false);
    s.lineTo(-w + r, d);
    s.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(-w, -d + r);
    s.absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false);
    geometry = new ShapeGeometry(s, 24);
    // Shape UVs are in metres; map them to 0..1 across the rug so tiled textures fit its size.
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w) / width, (uv.getY(i) + d) / depth);
    uv.needsUpdate = true;
    geometryCache.set(key, geometry);
  }
  return geometry;
}

