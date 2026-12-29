import { useMemo } from 'react';
import { floorDecorProps } from './decor.ts';
import type { DeskView } from './deskViews.ts';
import { useFloorScene } from './floorScene.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { Cafe } from './Cafe.tsx';
import { Kitchen } from './Kitchen.tsx';
import { Lounge } from './Lounge.tsx';
import { WallClocks } from './WallClocks.tsx';
import { PottedPlants } from './PottedPlants.tsx';
import { useSceneQuality } from './qualityContext.ts';

/**
 * Desk items, meeting-table things, wall art and clocks, the bookshelf, and
 * the coffee corner, all instanced: one mesh per shared part (`decor.ts`).
 */
export function Decor({ desks }: { desks: readonly DeskView[] }) {
  const { materials } = useFloorScene();
  const { rules } = useSceneQuality();
  const slotsKey = desks.map(({ slot }) => `${String(slot.x)},${String(slot.z)}`).join(';');
  const batches = useMemo(
    () => batchParts(floorDecorProps(materials, desks.map((d) => d.slot)), rules.smallPropShadows),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [materials, slotsKey, rules.smallPropShadows],
  );
  return (
    <group name="decor">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      <PottedPlants office />
      <Lounge />
      <Kitchen />
      <Cafe />
      <WallClocks />
    </group>
  );
}
