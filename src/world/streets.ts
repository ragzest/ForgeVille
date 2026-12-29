import { BufferGeometry, Float32BufferAttribute } from 'three';
import { TREE_SPECIES, plantRing, type PlantedTree } from './trees.ts';

/**
 * The block round the office as data: a lawn, a road loop with pavements
 * either side, a paved plaza at the door, and street trees along the
 * pavements. Units are metres on the ground plane, centred on the building.
 */

export interface Rect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Road centre lines: two running east–west at z = ±18 and two north–south at x = ±22. */
export const ROAD = { z: 18, x: 22, width: 6, pavement: 2.6, reach: 300 } as const;

/** The paved plaza round the building, with a strip of lawn before the inner pavements. */
export const PLAZA: Rect = { minX: -15, maxX: 15, minZ: -11.5, maxZ: 11.5 };

const half = ROAD.width / 2;

export function roadRects(): Rect[] {
  const r = ROAD.reach;
  return [
    ...[-ROAD.z, ROAD.z].map((z) => ({ minX: -r, maxX: r, minZ: z - half, maxZ: z + half })),
    ...[-ROAD.x, ROAD.x].map((x) => ({ minX: x - half, maxX: x + half, minZ: -r, maxZ: r })),
  ];
}

export function pavementRects(): Rect[] {
  const r = ROAD.reach;
  const p = ROAD.pavement;
  return [
    ...[-ROAD.z, ROAD.z].flatMap((z) => [
      { minX: -r, maxX: r, minZ: z - half - p, maxZ: z - half },
      { minX: -r, maxX: r, minZ: z + half, maxZ: z + half + p },
    ]),
    ...[-ROAD.x, ROAD.x].flatMap((x) => [
      { minX: x - half - p, maxX: x - half, minZ: -r, maxZ: r },
      { minX: x + half, maxX: x + half + p, minZ: -r, maxZ: r },
    ]),
    PLAZA,
  ];
}

/** Dashed centre lines: 3 m dashes every 9 m, kept out of the junctions. */
export function laneDashes(): Rect[] {
  const dashes: Rect[] = [];
  const w = 0.075;
  for (let s = -ROAD.reach + 4.5; s < ROAD.reach; s += 9) {
    if (Math.abs(Math.abs(s) - ROAD.x) > half + 2) {
      for (const z of [-ROAD.z, ROAD.z]) dashes.push({ minX: s - 1.5, maxX: s + 1.5, minZ: z - w, maxZ: z + w });
    }
    if (Math.abs(Math.abs(s) - ROAD.z) > half + 2) {
      for (const x of [-ROAD.x, ROAD.x]) dashes.push({ minX: x - w, maxX: x + w, minZ: s - 1.5, maxZ: s + 1.5 });
    }
  }
  return dashes;
}

/** Flat quads at height `y`, merged into one geometry with world-space UVs of `tile` metres. */
export function flatQuads(rects: readonly Rect[], y: number, tile: number): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  for (const { minX, maxX, minZ, maxZ } of rects) {
    // Two triangles facing up (counter-clockwise seen from above).
    const corners = [
      [minX, maxZ],
      [maxX, maxZ],
      [maxX, minZ],
      [minX, maxZ],
      [maxX, minZ],
      [minX, minZ],
    ] as const;
    for (const [x, z] of corners) {
      positions.push(x, y, z);
      uvs.push(x / tile, -z / tile);
      normals.push(0, 1, 0);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geometry;
}

export function insideRect(x: number, z: number, r: Rect, margin = 0): boolean {
  return x > r.minX - margin && x < r.maxX + margin && z > r.minZ - margin && z < r.maxZ + margin;
}

const hash = (n: number) => {
  const x = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
};

function tree(x: number, z: number, i: number, slim = false): PlantedTree {
  // Reuse the ring planter's species, view and size rules for one spot.
  const [t] = plantRing(1, 30, 30, 700 + i * 13);
  if (!t) throw new Error('No tree');
  if (!slim || t.species === 0) return { ...t, x, z };
  // Slim tree: the first species (a tall, narrow crown) at its own size.
  const species = TREE_SPECIES[0];
  if (!species) throw new Error('No tree species');
  const height = species.plantedHeight[0] + hash(i + 7) * (species.plantedHeight[1] - species.plantedHeight[0]);
  const size = (species.frameMetres * height) / species.height;
  return { ...t, x, z, species: 0, size, sink: species.groundFrac * size };
}

/**
 * Street trees in rows on every pavement, kept clear of junctions, plus a
 * scatter of park trees on the lawns beyond the roads, clear of `lots`
 * (tower footprints). Deterministic.
 */
export function streetTrees(lots: readonly Rect[] = []): PlantedTree[] {
  const out: PlantedTree[] = [];
  let i = 0;
  const outerZ = ROAD.z + half + 1.3;
  const outerX = ROAD.x + half + 1.3;
  const innerZ = ROAD.z - half - 1.3;
  const innerX = ROAD.x - half - 1.3;
  const clearOfJunction = (along: number, cross: number) => Math.abs(Math.abs(along) - cross) > half + ROAD.pavement + 1.5;
  for (let s = -66; s <= 66; s += 9) {
    for (const z of [-outerZ, outerZ]) if (clearOfJunction(s, ROAD.x)) out.push(tree(s, z, i++));
    for (const x of [-outerX, outerX]) if (clearOfJunction(s, ROAD.z)) out.push(tree(x, s, i++));
  }
  // Inner pavements face the office windows: slim trees, widely spaced, so the view stays open.
  for (let s = -15; s <= 15; s += 10) for (const z of [-innerZ, innerZ]) out.push(tree(s, z, i++, true));
  for (const x of [-innerX, innerX]) out.push(tree(x, 0, i++, true));
  // Park trees on the lawns beyond the roads, never on a road or pavement.
  const blocked = [...roadRects(), ...pavementRects(), ...lots];
  for (let k = 0; out.length < 140 && k < 400; k++) {
    const a = hash(k) * Math.PI * 2;
    const r = 34 + hash(k + 99) * 60;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (!blocked.some((b) => insideRect(x, z, b, 2))) out.push(tree(x, z, i++));
  }
  return out;
}

