import { useLayoutEffect, useMemo, useRef } from 'react';
import type { InstancedMesh } from 'three';
import { useFloorScene } from './floorScene.ts';
import type { DeskView } from './deskViews.ts';
import { batchParts, type Batch } from './instancing.ts';
import { GEOMETRIES, contactShadowMaterial } from './materials.ts';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { contactShadows, floorProps } from './props.ts';
import { useSceneQuality } from './qualityContext.ts';

/** Lays the unit plane flat on the floor. */
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

function useInstanceMatrices(matrices: Batch['matrices']) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [matrices]);
  return ref;
}

export function InstancedBatch({ batch }: { batch: Batch }) {
  const solid = useInstanceMatrices(batch.matrices);
  return (
    <instancedMesh
      // A new count needs a new mesh: instanced buffers are sized once.
      key={`solid:${String(batch.matrices.length)}`}
      ref={solid}
      args={[GEOMETRIES[batch.geometry], batch.material, batch.matrices.length]}
      castShadow={batch.castShadow}
      receiveShadow={batch.receiveShadow}
    />
  );
}

/**
 * Chairs, potted plants, and monitor bodies for the whole floor, one
 * instanced mesh per shared part. Screens stay
 * with their desks, since each paints its own picture.
 */
export function InstancedProps({ desks }: { desks: readonly DeskView[] }) {
  const { materials } = useFloorScene();
  const { rules } = useSceneQuality();
  // Desk views change with every snapshot; the props only move when the slots do.
  const slotsKey = desks.map(({ slot }) => `${String(slot.x)},${String(slot.z)}`).join(';');
  const batches = useMemo(
    () => batchParts(floorProps(materials, desks), rules.smallPropShadows),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [materials, slotsKey, rules.smallPropShadows],
  );
  const pools = useMemo(
    () =>
      contactShadows(desks).map(
        ({ x, z, width, depth }) => new Matrix4().compose(new Vector3(x, 0.013, z), FLAT, new Vector3(width, depth, 1)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slotsKey],
  );
  const poolRef = useInstanceMatrices(pools);
  return (
    <group name="instanced-props">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      <instancedMesh
        key={`pools:${String(pools.length)}`}
        ref={poolRef}
        args={[GEOMETRIES.plane, contactShadowMaterial(), pools.length]}
        renderOrder={1}
        raycast={() => null}
      />
    </group>
  );
}
