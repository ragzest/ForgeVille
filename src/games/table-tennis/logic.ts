/**
 * Table tennis against a colleague. Coordinates in metres: x across the table,
 * y above the playing surface, z along it from your end (0) to theirs (LENGTH).
 * Shots are aimed: a hit picks a landing spot and a flight time, and the ball
 * flies there under gravity. Pure logic, so it is testable without a canvas.
 */

export const LENGTH = 2.74;
export const HALF_WIDTH = 0.7625;
export const NET = { z: LENGTH / 2, height: 0.1525 } as const;
export const GRAVITY = 9.8;
export const BALL_RADIUS = 0.02;
/** Paddles meet the ball this far behind each end. */
export const REACH_Z = 0.15;
export const PADDLE_HALF = 0.16;
export const WIN_AT = 7;
export const STEP = 1 / 240;

export type Side = 'you' | 'them';

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface Rally {
  ball: Ball;
  /** Who hit it last. */
  hitter: Side;
  /** Bounces on the receiver's half since the last hit. */
  bounces: number;
  /** Shots in this rally, for the opponent's tiring. */
  shots: number;
}

export interface Score {
  readonly you: number;
  readonly them: number;
  readonly server: Side;
}

export function other(side: Side): Side {
  return side === 'you' ? 'them' : 'you';
}

/** Velocity from `from` to land at (x, z) on the table after `time` seconds. */
export function aimed(from: { x: number; y: number; z: number }, x: number, z: number, time: number): Pick<Ball, 'vx' | 'vy' | 'vz'> {
  return {
    vx: (x - from.x) / time,
    vy: (BALL_RADIUS - from.y + 0.5 * GRAVITY * time * time) / time,
    vz: (z - from.z) / time,
  };
}

/** Height of a flight over the net, for checking that a planned shot clears it. */
export function heightAtNet(from: { y: number; z: number }, v: { vy: number; vz: number }): number {
  const t = (NET.z - from.z) / v.vz;
  return from.y + v.vy * t - 0.5 * GRAVITY * t * t;
}

/**
 * A shot towards the other end. `place` -1..1 is how far across the table,
 * `pace` 0..1 is how hard (faster balls land deeper). Always clears the net.
 */
export function shot(from: { x: number; y: number; z: number }, by: Side, place: number, pace: number): Ball {
  const p = Math.max(-1, Math.min(1, place));
  const k = Math.max(0, Math.min(1, pace));
  const depth = 0.55 + 0.35 * k;
  const z = by === 'you' ? LENGTH * depth + LENGTH * 0.05 : LENGTH * (1 - depth) - LENGTH * 0.05;
  const x = p * HALF_WIDTH * 0.85;
  let time = 0.75 - 0.35 * k;
  let v = aimed(from, x, z, time);
  // Slow down until it clears the net with a little room.
  while (heightAtNet(from, v) < NET.height + 0.04 && time < 2) {
    time += 0.03;
    v = aimed(from, x, z, time);
  }
  return { x: from.x, y: from.y, z: from.z, ...v };
}

/** A serve from behind the server's end. */
export function serve(by: Side, place: number, pace = 0.3): Rally {
  const from = { x: 0, y: 0.25, z: by === 'you' ? -REACH_Z : LENGTH + REACH_Z };
  return { ball: shot(from, by, place, pace), hitter: by, bounces: 0, shots: 1 };
}

export type StepResult = { kind: 'flying' } | { kind: 'point'; to: Side; why: 'net' | 'out' | 'missed' | 'double' };

function onTable(b: Ball): boolean {
  return Math.abs(b.x) <= HALF_WIDTH && b.z >= 0 && b.z <= LENGTH;
}

/** Advances the ball one step: gravity, the net, and bounces on the table. */
export function stepBall(rally: Rally, dt = STEP): StepResult {
  const b = rally.ball;
  const prevZ = b.z;
  b.vy -= GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  const receiver = other(rally.hitter);
  // Into the net.
  if ((prevZ - NET.z) * (b.z - NET.z) <= 0 && prevZ !== b.z && b.y < NET.height && Math.abs(b.x) <= HALF_WIDTH + 0.15) {
    return { kind: 'point', to: receiver, why: 'net' };
  }
  if (b.y <= BALL_RADIUS && b.vy < 0) {
    if (!onTable(b)) {
      // Hit the floor area: a good shot the receiver missed, or out.
      return { kind: 'point', to: rally.bounces > 0 ? rally.hitter : receiver, why: rally.bounces > 0 ? 'missed' : 'out' };
    }
    const receiverHalf = receiver === 'them' ? b.z > NET.z : b.z < NET.z;
    if (!receiverHalf) return { kind: 'point', to: receiver, why: 'out' };
    if (rally.bounces >= 1) return { kind: 'point', to: rally.hitter, why: 'double' };
    rally.bounces += 1;
    b.y = BALL_RADIUS;
    b.vy = -b.vy * 0.75;
  }
  // Well past an end with nobody hitting it.
  if (b.z < -1.2 || b.z > LENGTH + 1.2 || b.y < -0.8) {
    return { kind: 'point', to: rally.bounces > 0 ? rally.hitter : receiver, why: rally.bounces > 0 ? 'missed' : 'out' };
  }
  return { kind: 'flying' };
}

/** True when `side` can meet the ball now: it is at their end, has bounced, and is coming their way. */
export function inReach(rally: Rally, side: Side): boolean {
  const b = rally.ball;
  if (rally.hitter === side || rally.bounces < 1) return false;
  return side === 'you' ? b.vz < 0 && b.z <= -REACH_Z * 0.2 && b.z >= -REACH_Z * 2 : b.vz > 0 && b.z >= LENGTH + REACH_Z * 0.2 && b.z <= LENGTH + REACH_Z * 2;
}

/** Does a paddle at `paddleX` cover the ball? */
export function covers(rally: Rally, paddleX: number): boolean {
  return Math.abs(rally.ball.x - paddleX) <= PADDLE_HALF + BALL_RADIUS && rally.ball.y > -0.05 && rally.ball.y < 1;
}

/** Returns the ball. Where it meets the paddle steers it, like a real bat face. */
export function hit(rally: Rally, by: Side, paddleX: number, pace: number, aimX: number): Rally {
  const b = rally.ball;
  const offset = (b.x - paddleX) / PADDLE_HALF;
  const place = Math.max(-1, Math.min(1, aimX + offset * 0.5));
  return { ball: shot({ x: b.x, y: Math.max(0.12, b.y), z: b.z }, by, place, pace), hitter: by, bounces: 0, shots: rally.shots + 1 };
}

/** Where the ball will cross the far reach line, for the opponent to move to. */
export function predictX(rally: Rally): number {
  const copy: Rally = { ...rally, ball: { ...rally.ball } };
  for (let i = 0; i < 2400; i++) {
    if (copy.ball.z >= LENGTH + REACH_Z * 0.5) return copy.ball.x;
    if (stepBall(copy).kind === 'point') return copy.ball.x;
  }
  return copy.ball.x;
}

export function addPoint(score: Score, to: Side): Score {
  const you = score.you + (to === 'you' ? 1 : 0);
  const them = score.them + (to === 'them' ? 1 : 0);
  // Serve changes every two points, and every point at deuce.
  const played = you + them;
  const deuce = you >= WIN_AT - 1 && them >= WIN_AT - 1;
  const swap = deuce || played % 2 === 0;
  return { you, them, server: swap ? other(score.server) : score.server };
}

export function winner(score: Score): Side | null {
  if (score.you >= WIN_AT && score.you - score.them >= 2) return 'you';
  if (score.them >= WIN_AT && score.them - score.you >= 2) return 'them';
  return null;
}
