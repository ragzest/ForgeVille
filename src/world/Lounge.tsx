import { Suspense, useMemo } from 'react';
import { useFloorScene } from './floorScene.ts';
import { assetUrl } from './assets.ts';
import { InstancedModel } from './InstancedModel.tsx';
import { LOUNGE, LOUNGE_RUG, byModel } from './lounge.ts';
import { GEOMETRIES, rugMaterial } from './materials.ts';

/** The window lounge and reading chair (`lounge.ts`), loaded after the room appears. */
export function Lounge() {
  const { floor } = useFloorScene();
  const groups = useMemo(() => byModel(LOUNGE), []);
  return (
    <group name="lounge">
      <mesh
        geometry={GEOMETRIES.plane}
        material={rugMaterial(floor.theme, LOUNGE_RUG.width, LOUNGE_RUG.depth)}
        rotation-x={-Math.PI / 2}
        position={[LOUNGE_RUG.x, 0.012, LOUNGE_RUG.z]}
        scale={[LOUNGE_RUG.width, LOUNGE_RUG.depth, 1]}
        receiveShadow
      />
      {groups.map(([model, placements]) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl('furniture', model)} placements={placements} />
        </Suspense>
      ))}
    </group>
  );
}
