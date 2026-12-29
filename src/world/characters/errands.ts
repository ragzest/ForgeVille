import type { Timestamp } from '../../domain/index.ts';
import { COFFEE_CART, MEETING_TABLE, type Point2 } from '../layout.ts';
import { findRoute } from './routes.ts';
import { SEATS, type Seat } from '../seats.ts';

/**
 * Small errands idle agents run between tasks: a coffee, a stretch, a chat at
 * the meeting table. Each one leaves the chair and comes back to it. The plan
 * is seeded from the agent id and the scenario clock, never `Math.random`, so
 * the same agent at the same scenario time always does the same thing.
 *
 * Presentation only: an errand moves a mesh. It never changes presence, and a
 * panel never sees it.
 */

export type ErrandKind = 'coffee' | 'stretch' | 'chat' | 'phone' | 'break';

export const ERRAND_KINDS: readonly ErrandKind[] = ['coffee', 'stretch', 'chat', 'phone', 'break'];

/** Walking pace, metres per second. */
export const WALK_SPEED = 1.1;

export interface ErrandPlan {
  readonly kind: ErrandKind;
  /** Seconds between the starts of two errands. */
  readonly period: number;
  /** Seconds into each period when the agent gets up. Never 0, so a new plan starts seated. */
  readonly start: number;
  /** Seconds spent at the spot. */
  readonly dwell: number;
  /** Chair to spot, through the aisles. Walked in reverse on the way back. */
  readonly path: readonly Point2[];
  /** Heading at the spot, as a yaw (0 faces north, towards the desks' monitors). */
  readonly facing: number;
  /** How much higher than a desk chair the person sits at the spot (a bar stool); 0 when standing. */
  readonly lift: number;
}

export type ErrandStage = 'out' | 'there' | 'back';

/** Where the agent is and what it is doing at one moment of an errand. */
export interface ErrandFrame {
  readonly kind: ErrandKind;
  readonly stage: ErrandStage;
  readonly position: Point2;
  readonly yaw: number;
  /** 0–1 through the current stage. */
  readonly progress: number;
  /** Seat height above a desk chair while sitting there; 0 on foot. */
  readonly lift: number;
}

/** Where an agent sits: on the chair just south of its desk slot. */
export function seatOf(slot: Point2): Point2 {
  return { x: slot.x, z: slot.z + 0.75 };
}

/** Where agents stand for a coffee: in front of the cart, facing it. */
export const COFFEE_SPOT: Point2 = { x: COFFEE_CART.center.x, z: COFFEE_CART.center.z - 0.75 };
/** Where agents stand for a chat: past the east end of the meeting table, by the glass. */
export const CHAT_SPOT: Point2 = { x: MEETING_TABLE.center.x + MEETING_TABLE.length / 2 + 1.25, z: MEETING_TABLE.center.z - 0.9 };


/** Yaw that faces along (dx, dz). The character's front is -z. */
export function yawToward(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

/** 32-bit FNV-1a hash of a string. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A small seeded generator (mulberry32): the same seed always gives the same sequence in [0, 1). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dedupe(points: readonly Point2[]): Point2[] {
  return points.filter((p, i) => {
    const prev = points[i - 1];
    return !prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 1e-3;
  });
}

/** Where people stand to take a call: in front of the north windows. */
export const PHONE_SPOTS: readonly Point2[] = [
  { x: -1.5, z: -5.7 },
  { x: 2.1, z: -5.7 },
];

/** Sitting height of a desk chair, which the people's seated clips are set for. */
export const DESK_SEAT_HEIGHT = 0.45;

/** Seats people take a break on: everywhere but the phone booths. */
export const BREAK_SEATS: readonly Seat[] = SEATS.filter((s) => s.kind !== 'booth');

/** The phone booths, where calls are taken. */
export const PHONE_BOOTHS: readonly Seat[] = SEATS.filter((s) => s.kind === 'booth');

/** How far in front of the booth's bench a caller stands, looking out through the glass. */
const BOOTH_STAND = 0.26;

/**
 * The booth a caller takes calls in, and where they stand inside it. Callers
 * are numbered (`caller`) so each booth has one, and two never share; the
 * rest take their calls at the windows.
 */
export function phoneBooth(caller: number): { booth: Seat; spot: Point2 } | null {
  const booth = PHONE_BOOTHS[caller];
  if (!booth) return null;
  // Forward along the bench's facing (yaw 0 faces -z, π/2 faces -x).
  const spot = { x: booth.position.x - Math.sin(booth.yaw) * BOOTH_STAND, z: booth.position.z - Math.cos(booth.yaw) * BOOTH_STAND };
  return { booth, spot };
}

/**
 * The seat this desk's person takes for a break. Desks step through the seats
 * five at a time, so neighbours never share one while there are enough.
 */
export function breakSeat(deskIndex: number): Seat | null {
  return BREAK_SEATS[(deskIndex * 5) % Math.max(1, BREAK_SEATS.length)] ?? null;
}

/** The spot an errand walks to from this desk. */
export function errandSpot(kind: Exclude<ErrandKind, 'stretch' | 'break'>, slot: Point2): Point2 {
  if (kind === 'coffee') return COFFEE_SPOT;
  if (kind === 'chat') return CHAT_SPOT;
  return PHONE_SPOTS.reduce((best, p) => (Math.abs(p.x - slot.x) < Math.abs(best.x - slot.x) ? p : best));
}

/**
 * Chair to the spot for an errand. The way is found round the furniture
 * (`routes.ts`), so new furniture never puts anyone through a sofa.
 */
export function errandPath(kind: ErrandKind, slot: Point2, deskIndex = 0, caller = deskIndex): Point2[] {
  const seat = seatOf(slot);
  if (kind === 'stretch') return [seat, { x: seat.x, z: seat.z + 0.4 }];
  if (kind === 'break') {
    const to = breakSeat(deskIndex);
    if (!to) return [seat, { x: seat.x, z: seat.z + 0.4 }];
    // Walk to the seat's approach point, then step in and sit.
    return dedupe([...(findRoute(seat, to.approach) ?? [seat, to.approach]), to.position]);
  }
  const call = kind === 'phone' ? phoneBooth(caller) : null;
  if (call) {
    // In through the booth's open front, then a step to the middle.
    return dedupe([...(findRoute(seat, call.booth.approach) ?? [seat, call.booth.approach]), call.spot]);
  }
  const spot = errandSpot(kind, slot);
  return [...(findRoute(seat, spot) ?? [seat, spot])];
}

export function pathLength(path: readonly Point2[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (a && b) total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

/** Point and heading a distance along a path. */
export function alongPath(path: readonly Point2[], distance: number): { position: Point2; yaw: number } {
  let left = Math.max(0, distance);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) continue;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= length || i === path.length - 1) {
      const t = length === 0 ? 1 : Math.min(1, left / length);
      return { position: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, yaw: yawToward(b.x - a.x, b.z - a.z) };
    }
    left -= length;
  }
  const only = path[0] ?? { x: 0, z: 0 };
  return { position: only, yaw: 0 };
}

/** Seconds an errand takes, from getting up to sitting down again. */
export function errandDuration(plan: Pick<ErrandPlan, 'path' | 'dwell'>): number {
  return (2 * pathLength(plan.path)) / WALK_SPEED + plan.dwell;
}

/**
 * The errand an idle agent runs, seeded from its id and the scenario clock.
 * Every `period` seconds it gets up at `start`, does `kind`, and sits back down.
 */
export function errandPlan(agentId: string, slot: Point2, clock: Timestamp, deskIndex = 0, caller = deskIndex): ErrandPlan {
  const random = seededRandom(hashString(`${agentId}|${clock}`));
  const picked = ERRAND_KINDS[Math.floor(random() * ERRAND_KINDS.length)] ?? 'stretch';
  const seatForBreak = picked === 'break' ? breakSeat(deskIndex) : null;
  // No seats on this floor: stretch instead.
  const kind: ErrandKind = picked === 'break' && !seatForBreak ? 'stretch' : picked;
  const path = errandPath(kind, slot, deskIndex, caller);
  const dwell = kind === 'stretch' ? 3.5 + random() * 1.5 : kind === 'phone' ? 8 + random() * 6 : kind === 'break' ? 10 + random() * 8 : 5 + random() * 4;
  const busy = errandDuration({ path, dwell });
  // Most of the time is spent at the desk: an errand every 35–60 s plus its own length.
  const period = busy + 35 + random() * 25;
  const start = 4 + random() * (period - busy - 8);
  const spot = path[path.length - 1] ?? seatOf(slot);
  const booth = kind === 'phone' ? phoneBooth(caller) : null;
  const facing =
    kind === 'phone'
      ? // Looking out (through the booth's glass, or a window), turned a little as people do on a call.
        (booth?.booth.yaw ?? 0) + (random() - 0.5) * 0.6
      : kind === 'coffee'
      ? yawToward(0, 1)
      : kind === 'chat'
        ? yawToward(MEETING_TABLE.center.x - spot.x, MEETING_TABLE.center.z - spot.z)
        : kind === 'break' && seatForBreak
          ? seatForBreak.yaw
          : 0;
  const lift = kind === 'break' && seatForBreak ? Math.max(0, seatForBreak.seatHeight - DESK_SEAT_HEIGHT) : 0;
  return { kind, period, start, dwell, path, facing, lift };
}

/**
 * What the agent is doing `t` seconds after the plan was adopted, or null when
 * it is in its chair. At t = 0 every plan is seated.
 */
export function errandAt(plan: ErrandPlan, t: number): ErrandFrame | null {
  if (t < 0) return null;
  const into = (t % plan.period) - plan.start;
  const walk = pathLength(plan.path) / WALK_SPEED;
  if (into < 0 || into >= 2 * walk + plan.dwell) return null;
  const length = pathLength(plan.path);
  if (into < walk) {
    const { position, yaw } = alongPath(plan.path, (into / walk) * length);
    return { kind: plan.kind, stage: 'out', position, yaw, progress: into / walk, lift: 0 };
  }
  if (into < walk + plan.dwell) {
    const position = plan.path[plan.path.length - 1] ?? { x: 0, z: 0 };
    return { kind: plan.kind, stage: 'there', position, yaw: plan.facing, progress: (into - walk) / plan.dwell, lift: plan.lift };
  }
  const back = (into - walk - plan.dwell) / walk;
  const reversed = [...plan.path].reverse();
  const { position, yaw } = alongPath(reversed, back * length);
  return { kind: plan.kind, stage: 'back', position, yaw, progress: back, lift: 0 };
}

/**
 * Picks up a route from wherever the person is now: straight to the route
 * point nearest them, then on along the route. For changes of plan mid-walk.
 */
export function rejoin(route: readonly Point2[], from: Point2): Point2[] {
  let nearest = 0;
  let best = Infinity;
  route.forEach((p, i) => {
    const d = Math.hypot(p.x - from.x, p.z - from.z);
    if (d < best) {
      best = d;
      nearest = i;
    }
  });
  return dedupe([from, ...route.slice(nearest)]);
}

/** Each person's own walking pace, metres per second: some stroll, some hurry. */
export function walkPace(agentId: string): number {
  return WALK_SPEED * (0.86 + (hashString(`pace|${agentId}`) % 1000) / 1000 * 0.3);
}
