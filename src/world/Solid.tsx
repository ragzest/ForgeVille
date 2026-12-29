import type { ReactNode } from 'react';
import type { Material } from 'three';
import { FloorSceneContext, type FloorScene } from './floorScene.ts';
import { GEOMETRIES, themeMaterials, type GeometryName } from './materials.ts';
import { isSmallProp } from './quality.ts';
import { useSceneQuality } from './qualityContext.ts';

export type Vec3 = [number, number, number];

export function FloorSceneProvider({ floor, interactive, reducedMotion, sky, children }: Omit<FloorScene, 'materials'> & { children: ReactNode }) {
  return (
    <FloorSceneContext.Provider value={{ floor, materials: themeMaterials(floor.theme), interactive, reducedMotion, sky }}>
      {children}
    </FloorSceneContext.Provider>
  );
}

const ORIGIN: Vec3 = [0, 0, 0];
const UNIT: Vec3 = [1, 1, 1];

export interface SolidProps {
  geometry?: GeometryName;
  material: Material;
  position?: Vec3;
  scale?: Vec3;
  rotation?: Vec3;
  /** Small props (mugs, books, monitor stands) drop their shadow on Low quality. */
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/**
 * A lit mesh on one of the shared unit geometries, scaled per mesh, so
 * repeated furniture costs no extra GPU memory.
 */
export function Solid({ geometry = 'box', material, position = ORIGIN, scale = UNIT, rotation = ORIGIN, castShadow = true, receiveShadow = true }: SolidProps) {
  const { rules } = useSceneQuality();
  const shadow = castShadow && (rules.smallPropShadows || !isSmallProp(scale));
  return <mesh geometry={GEOMETRIES[geometry]} material={material} position={position} scale={scale} rotation={rotation} castShadow={shadow} receiveShadow={receiveShadow} />;
}
