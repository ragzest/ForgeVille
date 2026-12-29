import { Suspense, useMemo } from 'react';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { assetUrl } from './assets.ts';
import { batchParts } from './instancing.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { InstancedModel, type Recolor } from './InstancedModel.tsx';
import type { Point2 } from './layout.ts';
import { OFFICE_PLANTS, officePlants, PLANT_MODELS, plantMatrix, pottedPlants } from './plants.ts';
import { useSceneQuality } from './qualityContext.ts';
import { PLANTER_BLACK, planterParts } from './softFurniture.ts';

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

/**
 * Real plants at every plant spot on the floor (`plants.ts`). Loads after the
 * room appears. Office floors (`office`) get money trees and calatheas in
 * matte black planters; elsewhere the terracotta-potted models.
 */
export function PottedPlants({
  spots,
  office = false,
  potColor,
  lift = 0,
}: { spots?: readonly Point2[]; office?: boolean; potColor?: string; /** Raise the plants, e.g. to sit in a planting bed. */ lift?: number } = {}) {
  const { tier } = useSceneQuality();
  if (office) return <OfficePlants spots={spots} castShadow={tier === 'high'} />;
  return <TerracottaPlants spots={spots} castShadow={tier === 'high'} potColor={potColor} lift={lift} />;
}

function TerracottaPlants({ spots, castShadow, potColor, lift }: { spots?: readonly Point2[] | undefined; castShadow: boolean; potColor?: string | undefined; lift: number }) {
  const byModel = useMemo(() => {
    const plants = pottedPlants(spots);
    return PLANT_MODELS.map((_, m) => plants.filter((p) => p.model === m).map((p) => plantMatrix(p).premultiply(new Matrix4().makeTranslation(0, lift, 0))));
  }, [spots, lift]);
  return (
    <group name="potted-plants">
      {PLANT_MODELS.map((model, m) => (
        <Suspense key={model.id} fallback={null}>
          {/* Plants cast shadows only on High: a shadow pass would double their triangles. */}
          <InstancedModel url={assetUrl('plants', model.id)} placements={byModel[m] ?? []} castShadow={castShadow} recolor={potRecolor(model.id, potColor)} />
        </Suspense>
      ))}
    </group>
  );
}

const UP = new Vector3(0, 1, 0);

function OfficePlants({ spots, castShadow }: { spots?: readonly Point2[] | undefined; castShadow: boolean }) {
  const { batches, models } = useMemo(() => {
    const plants = officePlants(spots);
    const planters = plants.map((p) => {
      const { radius, height } = OFFICE_PLANTS[p.kind].planter;
      return { placement: { position: [p.at.x, 0, p.at.z] as [number, number, number] }, parts: planterParts(PLANTER_BLACK, radius, height) };
    });
    const kinds = Object.keys(OFFICE_PLANTS) as (keyof typeof OFFICE_PLANTS)[];
    return {
      batches: batchParts(planters, true),
      models: kinds.map((kind) => ({
        model: OFFICE_PLANTS[kind].model,
        placements: plants
          .filter((p) => p.kind === kind)
          .map((p) =>
            new Matrix4().compose(
              new Vector3(p.at.x, OFFICE_PLANTS[kind].planter.height * 0.93, p.at.z),
              new Quaternion().setFromAxisAngle(UP, p.turn),
              new Vector3(p.scale, p.scale, p.scale),
            ),
          ),
      })),
    };
  }, [spots]);
  return (
    <group name="potted-plants">
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      {models.map(({ model, placements }) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl('plants', model)} placements={placements} castShadow={castShadow} />
        </Suspense>
      ))}
    </group>
  );
}
