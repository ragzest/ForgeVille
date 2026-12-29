import { useEffect, useMemo } from 'react';
import { MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type BufferGeometry } from 'three';
import { useSceneQuality } from './qualityContext.ts';
import { flatQuads, laneDashes, pavementRects, roadRects, type Rect } from './streets.ts';

/** Ground textures: Poly Haven CC0 sets at 512 px (`public/assets/ground/`). */
function groundMaterial(file: string, anisotropy: number): MeshStandardMaterial {
  const map = new TextureLoader().load(`${import.meta.env.BASE_URL}assets/ground/${file}.webp`);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.anisotropy = anisotropy;
  return new MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 });
}

const LAWN: Rect = { minX: -300, maxX: 300, minZ: -300, maxZ: 300 };

/**
 * Lawn, asphalt roads with dashed centre lines, and paved pavements and
 * plaza (`streets.ts`). Each surface is one merged mesh with world-space
 * UVs, so the whole street is four draw calls. `y` is ground level
 * relative to this floor.
 */
export function StreetGround({ y }: { y: number }) {
  const { tier } = useSceneQuality();
  const anisotropy = tier === 'low' ? 1 : 8;
  const materials = useMemo(
    () => ({
      lawn: groundMaterial('grass', anisotropy),
      road: groundMaterial('asphalt', anisotropy),
      paving: groundMaterial('pavement', anisotropy),
      paint: new MeshStandardMaterial({ color: '#e9e6dc', roughness: 0.7, metalness: 0 }),
    }),
    [anisotropy],
  );
  const geometries = useMemo<Record<keyof typeof materials, BufferGeometry>>(
    () => ({
      lawn: flatQuads([LAWN], 0, 4),
      road: flatQuads(roadRects(), 0.02, 5),
      paving: flatQuads(pavementRects(), 0.05, 2.4),
      paint: flatQuads(laneDashes(), 0.03, 1),
    }),
    [],
  );
  useEffect(
    () => () => {
      Object.values(materials).forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
    },
    [materials],
  );
  useEffect(
    () => () => {
      Object.values(geometries).forEach((g) => {
        g.dispose();
      });
    },
    [geometries],
  );
  return (
    <group position-y={y} name="street">
      {(Object.keys(geometries) as (keyof typeof materials)[]).map((k) => (
        <mesh key={k} geometry={geometries[k]} material={materials[k]} receiveShadow />
      ))}
    </group>
  );
}
