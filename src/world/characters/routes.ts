import { FLOOR, playerColliders, type Point2 } from '../layout.ts';
import type { Box2 } from '../player/movement.ts';

/**
 * Walking routes that find their own way round the furniture: an A* search
 * on a 10 cm grid over the floor's colliders (`playerColliders`, the same
 * boxes that stop the player), each grown by a person's half-width, then
 * pulled straight wherever there is a clear line. New furniture only has to
 * add its collider; every route then goes round it.
 *
 * Pure and deterministic. Routes are cached by their end points, so the cost
 * is paid once per pair, not per frame or per render.
 */

/** Grid cell size, metres. */
const CELL = 0.1;
/** Half a person's width plus a little air: how far a walker keeps from a collider. */
export const CLEARANCE = 0.3;

interface Grid {
  readonly cols: number;
  readonly rows: number;
  readonly minX: number;
  readonly minZ: number;
  readonly blocked: Uint8Array;
}

let cached: { boxes: readonly Box2[]; grid: Grid } | null = null;
const routes = new Map<string, readonly Point2[]>();

function gridFor(boxes: readonly Box2[]): Grid {
  if (cached?.boxes === boxes) return cached.grid;
  const minX = -FLOOR.width / 2;
  const minZ = -FLOOR.depth / 2;
  const cols = Math.round(FLOOR.width / CELL);
  const rows = Math.round(FLOOR.depth / CELL);
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const z = minZ + (r + 0.5) * CELL;
    for (let c = 0; c < cols; c++) {
      const x = minX + (c + 0.5) * CELL;
      if (boxes.some((b) => x > b.minX - CLEARANCE && x < b.maxX + CLEARANCE && z > b.minZ - CLEARANCE && z < b.maxZ + CLEARANCE)) {
        blocked[r * cols + c] = 1;
      }
    }
  }
  const grid = { cols, rows, minX, minZ, blocked };
  cached = { boxes, grid };
  routes.clear();
  return grid;
}

const cellOf = (g: Grid, p: Point2): [number, number] => [
  Math.min(g.cols - 1, Math.max(0, Math.floor((p.x - g.minX) / CELL))),
  Math.min(g.rows - 1, Math.max(0, Math.floor((p.z - g.minZ) / CELL))),
];
const centre = (g: Grid, c: number, r: number): Point2 => ({ x: g.minX + (c + 0.5) * CELL, z: g.minZ + (r + 0.5) * CELL });
const free = (g: Grid, c: number, r: number) => c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.blocked[r * g.cols + c] === 0;

/** The free cell nearest to a point, for end points that sit right beside furniture. */
function nearestFree(g: Grid, p: Point2): [number, number] | null {
  const [c0, r0] = cellOf(g, p);
  for (let ring = 0; ring < 20; ring++) {
    let best: [number, number] | null = null;
    let bestD = Infinity;
    for (let dr = -ring; dr <= ring; dr++) {
      for (let dc = -ring; dc <= ring; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
        const c = c0 + dc;
        const r = r0 + dr;
        if (!free(g, c, r)) continue;
        const q = centre(g, c, r);
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < bestD) {
          bestD = d;
          best = [c, r];
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** True when the straight line between two points stays in free cells. */
function clearLine(g: Grid, a: Point2, b: Point2): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const [c, r] = cellOf(g, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    if (!free(g, c, r)) return false;
  }
  return true;
}

const NEIGHBOURS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

function astar(g: Grid, start: [number, number], goal: [number, number]): Point2[] | null {
  const n = g.cols * g.rows;
  const gScore = new Float32Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const s = start[1] * g.cols + start[0];
  const goalIndex = goal[1] * g.cols + goal[0];
  const h = (i: number) => {
    const dc = Math.abs((i % g.cols) - goal[0]);
    const dr = Math.abs(Math.floor(i / g.cols) - goal[1]);
    return Math.max(dc, dr) + (Math.SQRT2 - 1) * Math.min(dc, dr);
  };
  // A small binary heap of [f, index].
  const heap: [number, number][] = [];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      const hp = heap[p];
      const hk = heap[k];
      if (!hp || !hk || hp[0] <= hk[0]) break;
      heap[p] = hk;
      heap[k] = hp;
      k = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        const hm = () => heap[m]?.[0] ?? Infinity;
        if ((heap[l]?.[0] ?? Infinity) < hm()) m = l;
        if ((heap[r]?.[0] ?? Infinity) < hm()) m = r;
        if (m === k) break;
        const a = heap[k];
        const b = heap[m];
        if (!a || !b) break;
        heap[k] = b;
        heap[m] = a;
        k = m;
      }
    }
    return top?.[1] ?? -1;
  };
  gScore[s] = 0;
  push(h(s), s);
  while (heap.length > 0) {
    const i = pop();
    if (i < 0) break;
    if (closed[i]) continue;
    closed[i] = 1;
    if (i === goalIndex) {
      const cells: Point2[] = [];
      for (let k = i; k >= 0; k = from[k] ?? -1) cells.push(centre(g, k % g.cols, Math.floor(k / g.cols)));
      return cells.reverse();
    }
    const c = i % g.cols;
    const r = Math.floor(i / g.cols);
    for (const [dc, dr, cost] of NEIGHBOURS) {
      const nc = c + dc;
      const nr = r + dr;
      // No cutting corners past a blocked cell.
      if (!free(g, nc, nr) || (dc !== 0 && dr !== 0 && (!free(g, c + dc, r) || !free(g, c, r + dr)))) continue;
      const j = nr * g.cols + nc;
      const tentative = (gScore[i] ?? Infinity) + cost;
      if (tentative < (gScore[j] ?? Infinity)) {
        gScore[j] = tentative;
        from[j] = i;
        push(tentative + h(j), j);
      }
    }
  }
  return null;
}

/** Drops every point a straight, clear line can skip. */
function pull(g: Grid, cells: readonly Point2[]): Point2[] {
  const out: Point2[] = [];
  let i = 0;
  while (i < cells.length) {
    const here = cells[i];
    if (!here) break;
    out.push(here);
    let j = cells.length - 1;
    while (j > i + 1 && !clearLine(g, here, cells[j] ?? here)) j--;
    i = j > i ? j : i + 1;
  }
  return out;
}

/**
 * A walkable route from `from` to `to` that keeps `CLEARANCE` from every
 * collider. The end points themselves may sit beside furniture (a chair, a
 * table); the route joins the free floor at the nearest clear spot. Null
 * when no way exists.
 */
export function findRoute(from: Point2, to: Point2, boxes: readonly Box2[] = floorColliders()): readonly Point2[] | null {
  const g = gridFor(boxes);
  const key = `${from.x.toFixed(3)},${from.z.toFixed(3)}>${to.x.toFixed(3)},${to.z.toFixed(3)}`;
  const hit = routes.get(key);
  if (hit) return hit;
  const a = nearestFree(g, from);
  const b = nearestFree(g, to);
  if (!a || !b) return null;
  const cells = astar(g, a, b);
  if (!cells) return null;
  const route = pull(g, [from, ...cells, to]).filter((p, i, all) => {
    const prev = all[i - 1];
    return !prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 1e-3;
  });
  routes.set(key, route);
  return route;
}

let floorBoxes: readonly Box2[] | null = null;
/** The floor's colliders, built once. */
export function floorColliders(): readonly Box2[] {
  floorBoxes ??= playerColliders();
  return floorBoxes;
}
