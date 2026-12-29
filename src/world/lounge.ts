import { Matrix4, Quaternion, Vector3 } from 'three';
import type { PlacedProp, Part } from './instancing.ts';
import { DECOR_FOOTPRINTS } from './layout.ts';
import { surface, tintedSurface } from './materials.ts';
import { arcLampParts, PLANTER_BLACK, planterParts, roundTableParts, sofaParts, sofaWidth, tubChairParts } from './softFurniture.ts';

/**
 * The lounge by the north windows, after the user's reference photos: a low
 * blue-grey bouclé modular sofa facing the view, two matching tub armchairs, a
 * round dark-marble coffee table on a pale rug, low calatheas in black
 * planters at the sofa's ends, and a reading corner by the bookshelf: a tub
 * chair under an arc floor lamp. Code-built from `softFurniture.ts`.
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

const SOFA_SEATS = 3;
const SOFA = { x: cx, z: cz + 0.5 } as const;
const TABLE = { x: cx, z: cz - 0.35, radius: 0.45, height: 0.38 } as const;
const CHAIRS = [-1, 1].map((sx) => ({ x: cx + sx * 1.3, z: cz - 0.3, rotationY: (-sx * Math.PI) / 2 }));
const LOW_PLANTERS = [-1, 1].map((sx) => ({ x: cx + sx * (sofaWidth(SOFA_SEATS) / 2 + 0.3), z: cz + 0.55 }));
const LOW_PLANTER = { radius: 0.24, height: 0.4 } as const;

const BLUE_GREY = tintedSurface('#5e6a75', 'boucle', 12);
const BLUE_GREY_SOFT = tintedSurface('#6a7681', 'boucle', 10);
const SEAM = surface('#46505a', 'fabric');
const MARBLE = surface('#2f2e2d', 'gloss');
const BOOK_COLORS = ['#c9bfae', '#2f3a4a', '#a6452c'] as const;

/** Every code-built piece of the lounge and the reading corner. */
export function loungeProps(): PlacedProp[] {
  const tub = tubChairParts(BLUE_GREY, BLUE_GREY_SOFT, SEAM);
  const books: Part[] = BOOK_COLORS.map((c, i) => ({ material: surface(c, 'matte'), position: [0.12, TABLE.height + 0.015 + i * 0.03, -0.05], scale: [0.24 - i * 0.03, 0.03, 0.17 - i * 0.02], rotation: [0, i * 0.2, 0], castShadow: false }));
  return [
    // Its back to the desks, facing the windows.
    { placement: { position: [SOFA.x, 0, SOFA.z], rotationY: Math.PI }, parts: sofaParts(SOFA_SEATS, BLUE_GREY, BLUE_GREY_SOFT) },
    ...CHAIRS.map((c): PlacedProp => ({ placement: { position: [c.x, 0, c.z], rotationY: c.rotationY }, parts: tub })),
    { placement: { position: [TABLE.x, 0, TABLE.z] }, parts: [...roundTableParts(MARBLE, TABLE.radius, TABLE.height), ...books] },
    ...LOW_PLANTERS.map((p): PlacedProp => ({ placement: { position: [p.x, 0, p.z] }, parts: planterParts(PLANTER_BLACK, LOW_PLANTER.radius, LOW_PLANTER.height) })),
    // The reading corner: turned to the room, its back to the bookshelf, with the lamp reaching over it.
    { placement: { position: [readingChair.center.x, 0, readingChair.center.z], rotationY: Math.PI / 2 + 0.5 }, parts: tub },
    // Its base by the wall, the bow reaching south-east over the chair.
    { placement: { position: [readingChair.center.x - 0.7, 0, readingChair.center.z + 0.65], rotationY: 2.32 }, parts: arcLampParts(0.95) },
  ];
}

/** Real plants: calatheas in the low planters by the sofa. */
export const LOUNGE_PLANTS: readonly ModelPlacement[] = LOW_PLANTERS.map((p, i) => ({ model: 'calathea', x: p.x, y: LOW_PLANTER.height * 0.93, z: p.z, rotationY: 0.8 + i * 2.1, scale: 1.15 }));

/** For tests: where the big pieces stand. */
export const LOUNGE_PIECES = { sofa: SOFA, table: TABLE, chairs: CHAIRS, readingChair: readingChair.center } as const;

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
