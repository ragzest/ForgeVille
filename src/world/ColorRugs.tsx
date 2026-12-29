import { useMemo } from 'react';
import { roundedRect, type ColorRug } from './rugShapes.ts';
import { surface } from './materials.ts';

/** Wool rugs: rounded shapes, optionally with a thin border, laid on the floor. */
export function ColorRugs({ rugs }: { rugs: readonly ColorRug[] }) {
  const meshes = useMemo(
    () =>
      rugs.flatMap((r) => {
        const rug = { y: 0.015 + r.layer * 0.006, x: r.x, z: r.z, geometry: roundedRect(r.width, r.depth, r.radius), material: surface(r.color, 'fabric') };
        if (!r.border) return [rug];
        const edge = { ...rug, y: rug.y - 0.003, geometry: roundedRect(r.width + 0.12, r.depth + 0.12, r.radius + 0.06), material: surface(r.border, 'fabric') };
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
