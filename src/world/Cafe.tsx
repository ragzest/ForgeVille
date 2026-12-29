import { Suspense, useMemo } from 'react';
import { assetUrl } from './assets.ts';
import { boothProps } from './booths.ts';
import { cafeProps, RECEPTION_SEATING } from './cafe.ts';
import { useFloorScene } from './floorScene.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel } from './lounge.ts';

/** Cafe tables and chairs (`cafe.ts`), phone booths and window bars (`booths.ts`), and the reception waiting seats in shared real models. */
export function Cafe() {
  const { materials } = useFloorScene();
  const batches = useMemo(() => batchParts([...cafeProps(materials), ...boothProps(materials)], true), [materials]);
  const groups = useMemo(() => byModel(RECEPTION_SEATING), []);
  return (
    <group name="cafe">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      {groups.map(([model, placements]) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl('furniture', model)} placements={placements} />
        </Suspense>
      ))}
    </group>
  );
}
