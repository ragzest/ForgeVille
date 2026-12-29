import { useGLTF } from '@react-three/drei';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import type { InstancedMesh, Material, Mesh, BufferGeometry, Matrix4 } from 'three';
import { useSceneQuality } from './qualityContext.ts';
import type { Point2 } from './layout.ts';
import { PLANT_MODELS, plantMatrix, plantUrl, pottedPlants, type PlantModel, type PottedPlant } from './plants.ts';

interface Part {
  readonly geometry: BufferGeometry;
  readonly material: Material;
  /** The mesh's transform inside the model. */
  readonly local: Matrix4;
}

function PartInstances({ part, plants, castShadow }: { part: Part; plants: readonly PottedPlant[]; castShadow: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    plants.forEach((plant, i) => {
      mesh.setMatrixAt(i, plantMatrix(plant).multiply(part.local));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [part, plants]);
  return <instancedMesh ref={ref} args={[part.geometry, part.material, plants.length]} castShadow={castShadow} receiveShadow />;
}

function ModelPlants({ model, plants }: { model: PlantModel; plants: readonly PottedPlant[] }) {
  // Meshopt only; no Draco, so nothing is fetched from a decoder CDN.
  const { scene } = useGLTF(plantUrl(model, import.meta.env.BASE_URL), false, true);
  const { tier } = useSceneQuality();
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const out: Part[] = [];
    scene.traverse((o) => {
      const mesh = o as Partial<Mesh>;
      if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
      const material = mesh.material as Material;
      out.push({ geometry: mesh.geometry, material, local: o.matrixWorld.clone() });
    });
    return out;
  }, [scene]);
  return (
    <>
      {parts.map((part, i) => (
        // Plants cast shadows only on High: a shadow pass would double their triangles.
        <PartInstances key={i} part={part} plants={plants} castShadow={tier === 'high'} />
      ))}
    </>
  );
}

/** Real potted plants at every plant spot on the floor (`plants.ts`). Loads after the room appears. */
export function PottedPlants({ spots }: { spots?: readonly Point2[] } = {}) {
  const plants = useMemo(() => pottedPlants(spots), [spots]);
  return (
    <group name="potted-plants">
      {PLANT_MODELS.map((model, m) => {
        const mine = plants.filter((p) => p.model === m);
        return mine.length > 0 ? (
          <Suspense key={model.id} fallback={null}>
            <ModelPlants model={model} plants={mine} />
          </Suspense>
        ) : null;
      })}
    </group>
  );
}
