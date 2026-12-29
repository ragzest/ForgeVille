import { Matrix4, Quaternion, Vector3 } from 'three';
import { PLANTS, type Point2 } from './layout.ts';

/**
 * Real potted plants: Poly Haven CC0 models, simplified to about 10k
 * triangles each and saved as meshopt GLBs in `public/assets/plants/`.
 * Every plant of one model shares its meshes as instances, so the whole
 * floor's plants are a handful of draw calls.
 */

export interface PlantModel {
  readonly id: string;
  /** Height of the model as authored, in metres. */
  readonly height: number;
  /** Planted height range, in metres. */
  readonly planted: readonly [number, number];
}

export const PLANT_MODELS: readonly PlantModel[] = [
  // A tall leafy shrub in a footed terracotta urn.
  { id: 'potted_plant_01', height: 1.336, planted: [1.35, 1.6] },
  // Arrowhead vine in a round terracotta pot.
  { id: 'potted_plant_02', height: 0.84, planted: [0.95, 1.15] },
];

const hash = (n: number) => {
  const x = Math.sin(n * 57.31 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

export interface PottedPlant {
  readonly model: number;
  readonly at: Point2;
  readonly scale: number;
  readonly turn: number;
}

/** One plant per spot in `PLANTS`: every third a tall urn, the rest round pots. Deterministic. */
export function pottedPlants(spots: readonly Point2[] = PLANTS): PottedPlant[] {
  return spots.map((at, i) => {
    const model = i % 3 === 0 ? 0 : 1;
    const spec = PLANT_MODELS[model];
    if (!spec) throw new Error('No plant model');
    const [lo, hi] = spec.planted;
    return { model, at, scale: (lo + hash(i) * (hi - lo)) / spec.height, turn: hash(i + 50) * Math.PI * 2 };
  });
}

const UP = new Vector3(0, 1, 0);

export function plantMatrix(plant: PottedPlant): Matrix4 {
  return new Matrix4().compose(
    new Vector3(plant.at.x, 0, plant.at.z),
    new Quaternion().setFromAxisAngle(UP, plant.turn),
    new Vector3(plant.scale, plant.scale, plant.scale),
  );
}

/**
 * Office plants (style guide v4: lots of lush green on dark walls, in matte
 * black planters): a money tree in a tall tapered planter at most spots, and
 * every third a calathea in a low wide one. Real Poly Haven CC0 models.
 */
export const OFFICE_PLANTS = {
  tree: { model: 'money_tree', planter: { radius: 0.25, height: 0.55 }, scale: [0.85, 1.05] },
  low: { model: 'calathea', planter: { radius: 0.27, height: 0.42 }, scale: [1.05, 1.3] },
} as const;

export interface OfficePlant {
  readonly kind: keyof typeof OFFICE_PLANTS;
  readonly at: Point2;
  readonly scale: number;
  readonly turn: number;
}

export function officePlants(spots: readonly Point2[] = PLANTS): OfficePlant[] {
  return spots.map((at, i) => {
    const kind = i % 3 === 2 ? 'low' : 'tree';
    const [lo, hi] = OFFICE_PLANTS[kind].scale;
    return { kind, at, scale: lo + hash(i + 7) * (hi - lo), turn: hash(i + 50) * Math.PI * 2 };
  });
}
