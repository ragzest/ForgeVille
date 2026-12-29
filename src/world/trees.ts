import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Street trees as billboards. Each species is a Poly Haven CC0 tree, rendered
 * offline from four sides in daylight into one strip of four square frames
 * (`public/assets/trees/<id>.webp`). In the scene a tree is a single quad
 * that turns to face the camera, so a full ring of real trees costs a dozen
 * draw calls and a few hundred triangles instead of millions.
 */

export interface TreeSpecies {
  readonly id: string;
  /** Frames in the strip, left to right: the tree seen from 0°, 90°, 180° and 270°. */
  readonly frames: number;
  /** Side of one square frame, in the source model's metres. */
  readonly frameMetres: number;
  /** Height of the tree itself in the source model, in metres. */
  readonly height: number;
  /** Where the ground sits in a frame, as a fraction of its height from the bottom. */
  readonly groundFrac: number;
  /** Height range of planted trees, in metres; each tree picks one from its hash. */
  readonly plantedHeight: readonly [number, number];
}

/** Measured by the bake (see `public/assets/CREDITS.md`). */
export const TREE_SPECIES: readonly TreeSpecies[] = [
  { id: 'tree_small_02', frames: 4, frameMetres: 5.293, height: 4.557, groundFrac: 0.0696, plantedHeight: [7, 9.5] },
  { id: 'island_tree_01', frames: 4, frameMetres: 6.905, height: 5.027, groundFrac: 0.1359, plantedHeight: [5.5, 7.5] },
  { id: 'jacaranda_tree', frames: 4, frameMetres: 31.654, height: 19.469, groundFrac: 0.1925, plantedHeight: [9, 12] },
];

export function treeUrl(species: TreeSpecies, base = '/'): string {
  return `${base}assets/trees/${species.id}.webp`;
}

const hash = (n: number) => {
  const x = Math.sin(n * 91.345 + 7.13) * 43758.5453;
  return x - Math.floor(x);
};

export interface PlantedTree {
  readonly x: number;
  readonly z: number;
  readonly species: number;
  readonly frame: number;
  /** Side of the billboard quad, in metres. */
  readonly size: number;
  /** How far the quad's bottom sits below the ground, so the trunk meets it. */
  readonly sink: number;
}

/**
 * Trees in a ring round the building, `inner` to `outer` metres from its
 * centre. Deterministic: species, frame and size come from the tree's index.
 */
export function plantRing(count: number, inner: number, outer: number, seed = 300): PlantedTree[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + hash(i + seed) * 0.15;
    const r = inner + hash(i + seed + 10) * (outer - inner);
    const speciesIndex = Math.floor(hash(i + seed + 20) * TREE_SPECIES.length) % TREE_SPECIES.length;
    const species = TREE_SPECIES[speciesIndex];
    if (!species) throw new Error('No tree species');
    const [lo, hi] = species.plantedHeight;
    const height = lo + hash(i + seed + 30) * (hi - lo);
    const size = (species.frameMetres * height) / species.height;
    return {
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      species: speciesIndex,
      frame: Math.floor(hash(i + seed + 40) * species.frames) % species.frames,
      size,
      sink: species.groundFrac * size,
    };
  });
}

const UP = new Vector3(0, 1, 0);

/** A billboard's matrix: standing at the tree, turned about y to face `eye`, scaled to its size. */
export function billboardMatrix(tree: PlantedTree, groundY: number, eye: { x: number; z: number }, out = new Matrix4()): Matrix4 {
  const yaw = Math.atan2(eye.x - tree.x, eye.z - tree.z);
  return out.compose(
    new Vector3(tree.x, groundY - tree.sink, tree.z),
    new Quaternion().setFromAxisAngle(UP, yaw),
    new Vector3(tree.size, tree.size, 1),
  );
}
