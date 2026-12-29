/**
 * The face, layered over every clip: eyelids that blink, and a head and eyes
 * that turn toward the player when they come close, or drift around the room
 * otherwise. Rocketbox's motion capture holds the head and eyes still, which
 * is what made people look like mannequins up close. Pure maths here; Person
 * applies it to the bones after the mixer runs.
 */

/** Sanitised bone names (three.js turns spaces into underscores). */
export const LID_BONES = {
  top: ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop'],
  bottom: ['Bip01_LEyeBlinkBottom', 'Bip01_REyeBlinkBottom'],
} as const;
export const EYE_BONES = ['Bip01_LEye', 'Bip01_REye'] as const;
export const HEAD_BONE = 'Bip01_Head';
export const NECK_BONE = 'Bip01_Neck';

/** How far each lid slides along its own x axis to close, in metres. */
export const LID_TRAVEL = { top: -0.012, bottom: 0.002 } as const;

/** Seconds one blink takes, closing and opening. */
export const BLINK_TIME = 0.16;

/** Deterministic noise in [0, 1) from an integer and a seed. */
function hash(n: number, seed: number): number {
  const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * How closed the eyes are at time `t` (0 open, 1 shut). Blinks come every
 * 2 to 6 seconds, at times that differ per person, and now and then twice in
 * a row, as people do.
 */
export function blinkAt(t: number, seed: number): number {
  const slot = 4;
  const n = Math.floor(t / slot);
  for (const k of [n - 1, n]) {
    const start = k * slot + hash(k, seed) * (slot - BLINK_TIME * 2);
    const local = t - start;
    const twice = hash(k, seed + 7) > 0.8;
    for (const at of twice ? [0, BLINK_TIME * 1.6] : [0]) {
      const u = (local - at) / BLINK_TIME;
      if (u >= 0 && u <= 1) return Math.sin(u * Math.PI) ** 0.6;
    }
  }
  return 0;
}

/** Farthest the head turns from the body, and how far the eyes add on top. */
export const HEAD_LIMIT = { yaw: 0.75, pitch: 0.4 } as const;
export const EYE_LIMIT = { yaw: 0.35, pitch: 0.2 } as const;

/** People notice the player within this distance (metres) and in front of them. */
export const NOTICE_RANGE = 2.8;
const NOTICE_ARC = 1.9;

interface Vec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface Gaze {
  readonly yaw: number;
  readonly pitch: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The clips hold the head bowed toward the desk; looking up at someone lifts it this much more. */
const LIFT = 0.15;

/** Someone at work looks up for this many seconds of every `GLANCE_EVERY`, then back to the screen. */
export const GLANCE = { for: 2.6, every: 7 } as const;

/**
 * Where someone wants to look, as yaw and pitch from straight ahead of their
 * body. `toPlayer` is the player's eye relative to the person's head, in the
 * person's own frame (+z forward, +x to their left, +y up). Out of range or
 * behind them, they drift around instead, slowly and a little at a time.
 * `busy` people (typing) only glance at the player now and then, and keep
 * their eyes on the screen otherwise. A `focus` (someone talking to them in a
 * meeting, in the same frame) wins over everything else.
 */
export function gazeTarget(toPlayer: Vec | null, t: number, seed: number, busy = false, focus: Vec | null = null): Gaze {
  if (focus) {
    const flat = Math.hypot(focus.x, focus.z);
    const yaw = clamp(Math.atan2(focus.x, focus.z), -HEAD_LIMIT.yaw - EYE_LIMIT.yaw, HEAD_LIMIT.yaw + EYE_LIMIT.yaw);
    return { yaw, pitch: clamp(Math.atan2(focus.y, flat) + LIFT, -0.45, 0.6) };
  }
  const glancing = !busy || (t + hash(2, seed) * GLANCE.every) % GLANCE.every < GLANCE.for;
  if (toPlayer && glancing) {
    const flat = Math.hypot(toPlayer.x, toPlayer.z);
    const yaw = Math.atan2(toPlayer.x, toPlayer.z);
    if (flat < NOTICE_RANGE && Math.abs(yaw) < NOTICE_ARC) {
      return { yaw: clamp(yaw, -HEAD_LIMIT.yaw - EYE_LIMIT.yaw, HEAD_LIMIT.yaw + EYE_LIMIT.yaw), pitch: clamp(Math.atan2(toPlayer.y, flat) + LIFT, -0.45, 0.6) };
    }
  }
  if (busy) return { yaw: 0, pitch: 0 };
  // Glances: hold one direction for a few seconds, then pick another.
  const slot = 3.5;
  const n = Math.floor(t / slot + hash(1, seed));
  return { yaw: (hash(n, seed + 3) - 0.5) * 0.8, pitch: (hash(n, seed + 5) - 0.6) * 0.25 };
}

/** What the eyes add, within their limits, to a head already turned by `head`. */
export function eyesFor(gaze: Gaze, head: Gaze): Gaze {
  return { yaw: clamp(wrap(gaze.yaw - head.yaw), -EYE_LIMIT.yaw, EYE_LIMIT.yaw), pitch: clamp(gaze.pitch - head.pitch, -EYE_LIMIT.pitch, EYE_LIMIT.pitch) };
}

/** Splits a gaze into the head's share and the eyes' extra, each within its limits. */
export function splitGaze(gaze: Gaze): { head: Gaze; eyes: Gaze } {
  const head = { yaw: clamp(gaze.yaw * 0.7, -HEAD_LIMIT.yaw, HEAD_LIMIT.yaw), pitch: clamp(gaze.pitch * 0.75, -HEAD_LIMIT.pitch, HEAD_LIMIT.pitch) };
  return { head, eyes: eyesFor(gaze, head) };
}

/** Moves `from` toward `to` with a time constant `tau` seconds, frame-rate independent. */
export function ease(from: number, to: number, dt: number, tau: number): number {
  return from + (to - from) * (1 - Math.exp(-dt / tau));
}
