import { Suspense, useMemo } from 'react';
import { Matrix4, Vector3 } from 'three';
import { assetUrl } from './assets.ts';
import { useFloorScene } from './floorScene.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { InstancedModel } from './InstancedModel.tsx';
import { ISLAND_PENDANTS, kitchenProps } from './kitchen.ts';

/** The kitchen counter, island and stools (`kitchen.ts`), with pendants over the island. */
export function Kitchen() {
  const { materials } = useFloorScene();
  const batches = useMemo(() => batchParts(kitchenProps(materials), true), [materials]);
  const pendants = useMemo(() => ISLAND_PENDANTS.map((p) => new Matrix4().setPosition(new Vector3(p.x, p.y, p.z))), []);
  return (
    <group name="kitchen">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      <Suspense fallback={null}>
        <InstancedModel url={assetUrl('furniture', 'modern_ceiling_lamp_01')} placements={pendants} castShadow={false} />
      </Suspense>
    </group>
  );
}
