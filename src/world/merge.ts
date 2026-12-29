import type { BufferGeometry, Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { partMatrix, type Part } from './instancing.ts';
import { GEOMETRIES } from './materials.ts';

/** One merged mesh: every part that shares a material and shadow setting. */
export interface MergedGroup {
  readonly material: Material;
  readonly geometry: BufferGeometry;
  readonly castShadow: boolean;
}

/**
 * Bakes a list of parts into one geometry per material (and shadow setting),
 * so a rigid assembly (a head with its hair, nose, and ears) is a couple of
 * draw calls instead of a dozen. Parts keep their own position, rotation, and
 * scale; normals are transformed with them.
 */
export function mergeParts(parts: readonly Part[]): MergedGroup[] {
  const groups = new Map<string, { material: Material; castShadow: boolean; pieces: BufferGeometry[] }>();
  for (const part of parts) {
    const castShadow = part.castShadow ?? true;
    const key = `${part.material.uuid}|${String(castShadow)}`;
    let group = groups.get(key);
    if (!group) {
      group = { material: part.material, castShadow, pieces: [] };
      groups.set(key, group);
    }
    // Some shapes (rounded boxes) are unindexed, so every piece is flattened to merge cleanly.
    const source = GEOMETRIES[part.geometry ?? 'box'];
    const piece = (source.index ? source.toNonIndexed() : source.clone()).applyMatrix4(partMatrix(part));
    // Merging needs one attribute layout; some shapes carry extras.
    for (const name of Object.keys(piece.attributes)) if (!['position', 'normal', 'uv'].includes(name)) piece.deleteAttribute(name);
    group.pieces.push(piece);
  }
  return [...groups.values()].map(({ material, castShadow, pieces }) => {
    const geometry = mergeGeometries(pieces);
    pieces.forEach((p) => {
      p.dispose();
    });
    return { material, castShadow, geometry };
  });
}

/** A stable key for a parts list, so a merge reruns only when a part changes. */
export function partsKey(parts: readonly Part[]): string {
  return parts.map((p) => `${p.geometry ?? 'box'}:${p.material.uuid}:${String(p.position)}:${String(p.scale)}:${String(p.rotation)}:${String(p.castShadow)}`).join('|');
}
