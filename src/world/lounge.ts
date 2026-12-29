import { Matrix4, Quaternion, Vector3 } from 'three';
import { DECOR_FOOTPRINTS, WALL } from './layout.ts';

/**
 * A lounge by the north windows: a leather sofa facing the view, two
 * armchairs and a concrete coffee table on a rug, a pendant lamp above, and
 * a swivel reading chair by the bookshelf. All Poly Haven CC0 models in
 * `public/assets/furniture/`; every model faces +z as authored.
 */

export interface ModelPlacement {
  readonly model: string;
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  /** Turn about y; 0 faces south (+z), π faces the north windows. */
  readonly rotationY: number;
  /** Uniform scale; 1 keeps the model's real size. */
  readonly scale?: number;
}

const { lounge, readingChair } = DECOR_FOOTPRINTS;
const cx = lounge.center.x;
const cz = lounge.center.z;

/** Height of the pendant lamp model; it hangs with its top on the ceiling. */
const PENDANT_HEIGHT = 0.952;

export const LOUNGE: readonly ModelPlacement[] = [
  { model: 'sofa_02', x: cx, z: cz + 0.6, rotationY: Math.PI },
  { model: 'modern_coffee_table_01', x: cx, z: cz - 0.35, rotationY: 0 },
  { model: 'modern_arm_chair_01', x: cx - 1.3, z: cz - 0.35, rotationY: Math.PI / 2 },
  { model: 'modern_arm_chair_01', x: cx + 1.3, z: cz - 0.35, rotationY: -Math.PI / 2 },
  { model: 'modern_ceiling_lamp_01', x: cx, y: WALL.height - PENDANT_HEIGHT, z: cz - 0.35, rotationY: 0 },
  // Turned towards the room, with its back to the bookshelf corner.
  { model: 'mid_century_lounge_chair', x: readingChair.center.x, z: readingChair.center.z, rotationY: Math.PI / 2 + 0.5 },
];

/** The rug under the lounge: centre and size on the floor. */
export const LOUNGE_RUG = { x: cx, z: cz - 0.15, width: 3.3, depth: 2.3 } as const;

const UP = new Vector3(0, 1, 0);

export function placementMatrix(p: ModelPlacement): Matrix4 {
  return new Matrix4().compose(new Vector3(p.x, p.y ?? 0, p.z), new Quaternion().setFromAxisAngle(UP, p.rotationY), new Vector3(1, 1, 1).multiplyScalar(p.scale ?? 1));
}

/** Placements grouped by model, in first-seen order. */
export function byModel(placements: readonly ModelPlacement[]): [string, Matrix4[]][] {
  const groups = new Map<string, Matrix4[]>();
  for (const p of placements) {
    const list = groups.get(p.model) ?? [];
    list.push(placementMatrix(p));
    groups.set(p.model, list);
  }
  return [...groups.entries()];
}
