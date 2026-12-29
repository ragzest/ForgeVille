import { Suspense, useMemo } from 'react';
import { MeshStandardMaterial } from 'three';
import { assetUrl } from './assets.ts';
import { boothProps } from './booths.ts';
import { cafeProps, RECEPTION_SEATING } from './cafe.ts';
import { useFloorScene } from './floorScene.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel } from './lounge.ts';
import { meetingProps, MEETING_PLANTS, MEETING_RUG } from './meeting.ts';
import { paintMeetingRug } from './meetingRug.ts';
import { GEOMETRIES } from './materials.ts';
import { SURFACE_SETS, surfaceMaps } from './textures.ts';
import { usePaintedTexture } from './useTexture.ts';
import { storageProps, TABLETOP_PLANTS } from './storage.ts';

/** Real plant models, kept in the plants folder. Only the floor-standing money trees cast shadows. */
const PLANT_IDS = new Set(['potted_plant_04', 'money_tree', 'calathea']);

/** The boardroom rug: its painted pattern over the carpet's pile. */
function MeetingRug() {
  const { x, z, width, depth } = MEETING_RUG;
  const map = usePaintedTexture(`meeting-rug|${String(width)}|${String(depth)}`, () => paintMeetingRug(width, depth));
  const material = useMemo(() => {
    const { normalMap } = surfaceMaps(SURFACE_SETS.carpet, width, depth);
    return new MeshStandardMaterial({ color: map ? '#ffffff' : '#1c2840', map, normalMap, roughness: 1, alphaTest: 0.5, transparent: false });
  }, [map, width, depth]);
  return <mesh geometry={GEOMETRIES.plane} material={material} rotation-x={-Math.PI / 2} position={[x, 0.013, z]} scale={[width, depth, 1]} receiveShadow />;
}

/** Cafe tables and chairs (`cafe.ts`), phone booths and window bars (`booths.ts`), storage (`storage.ts`), the meeting room (`meeting.ts`), and the reception waiting seats in shared real models. */
export function Cafe() {
  const { materials } = useFloorScene();
  const batches = useMemo(() => batchParts([...cafeProps(materials), ...boothProps(materials), ...storageProps(materials), ...meetingProps()], true), [materials]);
  const groups = useMemo(() => byModel([...RECEPTION_SEATING, ...TABLETOP_PLANTS, ...MEETING_PLANTS]), []);
  return (
    <group name="cafe">
      <MeetingRug />
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      {groups.map(([model, placements]) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl(PLANT_IDS.has(model) ? 'plants' : 'furniture', model)} placements={placements} castShadow={!PLANT_IDS.has(model) || model === 'money_tree'} />
        </Suspense>
      ))}
    </group>
  );
}
