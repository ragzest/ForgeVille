import { Suspense, useMemo } from 'react';
import { Matrix4 } from 'three';
import { assetUrl } from './assets.ts';
import { InstancedModel, type Recolor } from './InstancedModel.tsx';
import type { Point2 } from './layout.ts';
import { PLANT_MODELS, plantMatrix, pottedPlants } from './plants.ts';
import { useSceneQuality } from './qualityContext.ts';

/** Plant pots in another colour, e.g. white for the modern floors. */
const POT_COLORS = new Map<string, Recolor>();
function potRecolor(id: string, color: string | undefined): Recolor | undefined {
  if (!color) return undefined;
  const key = `${id}|${color}`;
  let r = POT_COLORS.get(key);
  if (!r) {
    r = { [`${id}_pot`]: color };
    POT_COLORS.set(key, r);
  }
  return r;
}

/** Real potted plants at every plant spot on the floor (`plants.ts`). Loads after the room appears. */
export function PottedPlants({ spots, potColor, lift = 0 }: { spots?: readonly Point2[]; potColor?: string; /** Raise the plants, e.g. to sit in a planting bed. */ lift?: number } = {}) {
  const { tier } = useSceneQuality();
  const byModel = useMemo(() => {
    const plants = pottedPlants(spots);
    return PLANT_MODELS.map((_, m) => plants.filter((p) => p.model === m).map((p) => plantMatrix(p).premultiply(new Matrix4().makeTranslation(0, lift, 0))));
  }, [spots, lift]);
  return (
    <group name="potted-plants">
      {PLANT_MODELS.map((model, m) => (
        <Suspense key={model.id} fallback={null}>
          {/* Plants cast shadows only on High: a shadow pass would double their triangles. */}
          <InstancedModel url={assetUrl('plants', model.id)} placements={byModel[m] ?? []} castShadow={tier === 'high'} recolor={potRecolor(model.id, potColor)} />
        </Suspense>
      ))}
    </group>
  );
}
