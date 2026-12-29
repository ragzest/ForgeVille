import { Suspense, useMemo } from 'react';
import { assetUrl } from './assets.ts';
import { boothProps } from './booths.ts';
import { cafeProps, RECEPTION_SEATING } from './cafe.ts';
import { useFloorScene } from './floorScene.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel } from './lounge.ts';
import { storageProps, TABLETOP_PLANTS } from './storage.ts';

/** Cafe tables and chairs (`cafe.ts`), phone booths and window bars (`booths.ts`), storage (`storage.ts`), and the reception waiting seats in shared real models. */
export function Cafe() {
  const { materials } = useFloorScene();
  const batches = useMemo(() => batchParts([...cafeProps(materials), ...boothProps(materials), ...storageProps(materials)], true), [materials]);
  const groups = useMemo(() => byModel([...RECEPTION_SEATING, ...TABLETOP_PLANTS]), []);
  return (
    <group name="cafe">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      {groups.map(([model, placements]) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl(model.startsWith('potted_') ? 'plants' : 'furniture', model)} placements={placements} castShadow={!model.startsWith('potted_')} />
        </Suspense>
      ))}
    </group>
  );
}
