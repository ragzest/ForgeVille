import { Suspense, useMemo } from 'react';
import { assetUrl } from './assets.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel, LOUNGE_PLANTS, LOUNGE_RUG, loungeProps } from './lounge.ts';
import { GEOMETRIES, tintedSurface } from './materials.ts';

/** A pale wool rug under the lounge, its pile at about a metre a repeat. */
const RUG = tintedSurface('#a8a093', 'carpet', 3);

/** The window lounge and reading corner (`lounge.ts`). */
export function Lounge() {
  const batches = useMemo(() => batchParts(loungeProps(), true), []);
  const groups = useMemo(() => byModel(LOUNGE_PLANTS), []);
  return (
    <group name="lounge">
      <mesh geometry={GEOMETRIES.plane} material={RUG} rotation-x={-Math.PI / 2} position={[LOUNGE_RUG.x, 0.012, LOUNGE_RUG.z]} scale={[LOUNGE_RUG.width, LOUNGE_RUG.depth, 1]} receiveShadow />
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      {groups.map(([model, placements]) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl('plants', model)} placements={placements} castShadow={false} />
        </Suspense>
      ))}
    </group>
  );
}
