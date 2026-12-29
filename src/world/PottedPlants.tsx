import { Suspense, useMemo } from 'react';
import { assetUrl } from './assets.ts';
import { InstancedModel } from './InstancedModel.tsx';
import { PLANT_MODELS, plantMatrix, pottedPlants } from './plants.ts';
import { useSceneQuality } from './qualityContext.ts';

/** Real potted plants at every plant spot on the floor (`plants.ts`). Loads after the room appears. */
export function PottedPlants() {
  const { tier } = useSceneQuality();
  const byModel = useMemo(() => {
    const plants = pottedPlants();
    return PLANT_MODELS.map((_, m) => plants.filter((p) => p.model === m).map(plantMatrix));
  }, []);
  return (
    <group name="potted-plants">
      {PLANT_MODELS.map((model, m) => (
        <Suspense key={model.id} fallback={null}>
          {/* Plants cast shadows only on High: a shadow pass would double their triangles. */}
          <InstancedModel url={assetUrl('plants', model.id)} placements={byModel[m] ?? []} castShadow={tier === 'high'} />
        </Suspense>
      ))}
    </group>
  );
}
