import { useMemo } from 'react';
import { roundedRect, type ColorRug } from './rugShapes.ts';
import { MeshStandardMaterial } from 'three';
import { SURFACE_SETS, surfaceMaps, tint } from './textures.ts';

const rugCache = new Map<string, MeshStandardMaterial>();

/** Wool pile: the carpet set's albedo and normal maps under the rug's colour, sized to the rug. */
function pile(color: string, width: number, depth: number): MeshStandardMaterial {
  const key = `${color}|${String(width)}|${String(depth)}`;
  let m = rugCache.get(key);
  if (!m) {
    const maps = surfaceMaps(SURFACE_SETS.carpet, width * 1.6, depth * 1.6);
    m = maps.map ? new MeshStandardMaterial({ color: tint(color), roughness: 1, metalness: 0, ...maps }) : new MeshStandardMaterial({ color, roughness: 1, metalness: 0 });
    rugCache.set(key, m);
  }
  return m;
}

/** Wool rugs: rounded shapes, optionally with a thin border, laid on the floor. */
export function ColorRugs({ rugs }: { rugs: readonly ColorRug[] }) {
  const meshes = useMemo(
    () =>
      rugs.flatMap((r) => {
        const rug = { y: 0.015 + r.layer * 0.006, x: r.x, z: r.z, geometry: roundedRect(r.width, r.depth, r.radius), material: pile(r.color, r.width, r.depth) };
        if (!r.border) return [rug];
        const edge = { ...rug, y: rug.y - 0.003, geometry: roundedRect(r.width + 0.12, r.depth + 0.12, r.radius + 0.06), material: pile(r.border, r.width + 0.12, r.depth + 0.12) };
        return [edge, rug];
      }),
    [rugs],
  );
  return (
    <group name="color-rugs">
      {meshes.map(({ x, y, z, geometry, material }, i) => (
        <mesh key={i} geometry={geometry} material={material} rotation-x={-Math.PI / 2} position={[x, y, z]} receiveShadow />
      ))}
    </group>
  );
}
