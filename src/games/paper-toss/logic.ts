/**
 * Paper toss: throw a crumpled sheet into a bin a few metres away, with a desk
 * fan blowing across the aisle. Pure maths, no rendering, so it is testable.
 *
 * Coordinates: metres; x to the right, y up, z away from the thrower.
 */

export const GRAVITY = 9.8;
export const HAND = { x: 0, y: 1.25, z: 0 } as const;
export const BIN = { radius: 0.17, height: 0.36 } as const;
export const BALL_RADIUS = 0.04;
export const THROWS = 10;
/** Launch angle above horizontal. */
export const ELEVATION = 0.75;
export const MIN_SPEED = 3;
export const MAX_SPEED = 9;
/** Largest sideways aim, radians either way. */
export const MAX_YAW = 0.35;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Where the bin is and how hard the fan blows (sideways acceleration, m/s²; + is right). */
export interface Setup {
  readonly level: number;
  readonly distance: number;
  readonly binX: number;
  readonly wind: number;
}

export type Outcome = 'in' | 'rim-out' | 'short' | 'long' | 'wide';

export interface Flight {
  /** Ball centre every simulation step, from release to rest. */
  readonly path: readonly Vec3[];
  readonly outcome: Outcome;
}

export const STEP = 1 / 120;

/** A small seeded generator so a game can be replayed in tests. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** The bin moves back a little each level and the fan gets stronger. */
export function setupFor(level: number, random: () => number): Setup {
  const distance = Math.min(2.4 + level * 0.45, 6.2);
  const binX = (random() - 0.5) * Math.min(0.4 + level * 0.15, 1.2);
  const gust = Math.min(0.4 + level * 0.35, 2.4);
  const wind = Math.round((random() * 2 - 1) * gust * 10) / 10;
  return { level, distance, binX, wind };
}

/** Release velocity for an aim (-1 left .. 1 right) and power (0 .. 1). */
export function launchVelocity(aim: number, power: number): Vec3 {
  const a = Math.max(-1, Math.min(1, aim));
  const p = Math.max(0, Math.min(1, power));
  const speed = MIN_SPEED + p * (MAX_SPEED - MIN_SPEED);
  const yaw = a * MAX_YAW;
  const flat = speed * Math.cos(ELEVATION);
  return { x: flat * Math.sin(yaw), y: speed * Math.sin(ELEVATION), z: flat * Math.cos(yaw) };
}

/** Flies one throw to the end and says how it went. */
export function simulate(setup: Setup, aim: number, power: number): Flight {
  const v = launchVelocity(aim, power);
  const p: Vec3 = { ...HAND };
  const path: Vec3[] = [{ ...p }];
  for (let i = 0; i < 2000; i++) {
    const prevY = p.y;
    v.x += setup.wind * STEP;
    v.y -= GRAVITY * STEP;
    p.x += v.x * STEP;
    p.y += v.y * STEP;
    p.z += v.z * STEP;
    path.push({ ...p });
    // Coming down through the rim's height: in, off the rim, or past it.
    if (prevY >= BIN.height && p.y < BIN.height) {
      const off = Math.hypot(p.x - setup.binX, p.z - setup.distance);
      if (off <= BIN.radius) {
        // Drop to the bottom of the bin.
        for (let y = p.y; y > 0.06; y -= 0.04) path.push({ x: setup.binX + (p.x - setup.binX) * 0.5, y, z: setup.distance + (p.z - setup.distance) * 0.5 });
        return { path, outcome: 'in' };
      }
      if (off <= BIN.radius + BALL_RADIUS * 2) {
        // Clips the rim and pops away from the bin.
        const dx = (p.x - setup.binX) / off;
        const dz = (p.z - setup.distance) / off;
        v.x = dx * 1.2;
        v.z = dz * 1.2;
        v.y = 1.1;
        return { path: [...path, ...roll(p, v)], outcome: 'rim-out' };
      }
    }
    if (p.y <= BALL_RADIUS) {
      p.y = BALL_RADIUS;
      const outcome = Math.abs(p.x - setup.binX) > BIN.radius * 2.5 && Math.abs(p.z - setup.distance) < 0.6 ? 'wide' : p.z < setup.distance ? 'short' : 'long';
      return { path, outcome };
    }
  }
  return { path, outcome: 'long' };
}

/** A short bounce to the floor after a rim hit. */
function roll(from: Vec3, velocity: Vec3): Vec3[] {
  const p = { ...from };
  const v = { ...velocity };
  const out: Vec3[] = [];
  for (let i = 0; i < 240 && p.y > BALL_RADIUS; i++) {
    v.y -= GRAVITY * STEP;
    p.x += v.x * STEP;
    p.y = Math.max(BALL_RADIUS, p.y + v.y * STEP);
    p.z += v.z * STEP;
    out.push({ ...p });
  }
  return out;
}

/** Points for a basket: farther bins are worth more. */
export function pointsFor(setup: Setup, outcome: Outcome): number {
  return outcome === 'in' ? 1 + setup.level : 0;
}

export interface GameState {
  readonly setup: Setup;
  readonly throwsLeft: number;
  readonly score: number;
  readonly streak: number;
  readonly last: Outcome | null;
}

export function newGame(random: () => number): GameState {
  return { setup: setupFor(0, random), throwsLeft: THROWS, score: 0, streak: 0, last: null };
}

/** Applies a finished throw: a basket moves the bin back; a miss keeps it but the fan changes. */
export function afterThrow(state: GameState, outcome: Outcome, random: () => number): GameState {
  const scored = outcome === 'in';
  const level = scored ? state.setup.level + 1 : state.setup.level;
  return {
    setup: setupFor(level, random),
    throwsLeft: state.throwsLeft - 1,
    score: state.score + pointsFor(state.setup, outcome),
    streak: scored ? state.streak + 1 : 0,
    last: outcome,
  };
}

/** Feedback line for the last throw. */
export function outcomeText(outcome: Outcome, streak: number): string {
  switch (outcome) {
    case 'in':
      return streak >= 3 ? `Nothing but bin! ${String(streak)} in a row` : 'Swish!';
    case 'rim-out':
      return 'Off the rim';
    case 'short':
      return 'Short';
    case 'long':
      return 'Too long';
    case 'wide':
      return 'Wide';
  }
}
