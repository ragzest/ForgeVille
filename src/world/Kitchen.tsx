import { useMemo } from 'react';
import { useFloorScene } from './floorScene.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { kitchenProps } from './kitchen.ts';

/** The kitchen counter, island, stools and the pendant over the island (`kitchen.ts`). */
export function Kitchen() {
  const { materials } = useFloorScene();
  const batches = useMemo(() => batchParts(kitchenProps(materials), true), [materials]);
  return (
    <group name="kitchen">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
    </group>
  );
}
