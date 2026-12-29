import { describe, expect, it } from 'vitest';
import { BLINK_TIME, blinkAt, ease, EYE_LIMIT, eyesFor, gazeTarget, GLANCE, HEAD_LIMIT, NOTICE_RANGE, splitGaze } from './face.ts';

const sample = (seed: number, from: number, to: number, step = 0.01) => {
  const out: number[] = [];
  for (let t = from; t < to; t += step) out.push(blinkAt(t, seed));
  return out;
};

/** Start times of each blink in a run of samples. */
const blinks = (values: number[], step = 0.01) => values.flatMap((v, i) => (v > 0 && (values[i - 1] ?? 0) === 0 ? [i * step] : []));

describe('blinking', () => {
  it('stays between open and shut, and is mostly open', () => {
    const values = sample(0.4, 0, 120);
    expect(Math.min(...values)).toBe(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.max(...values)).toBeGreaterThan(0.95);
    expect(values.filter((v) => v > 0).length / values.length).toBeLessThan(0.12);
  });

  it('blinks every few seconds, never holding the eyes shut', () => {
    const values = sample(1.7, 0, 120);
    const starts = blinks(values);
    expect(starts.length).toBeGreaterThan(20);
    expect(starts.length).toBeLessThan(60);
    let run = 0;
    for (const v of values) {
      run = v > 0 ? run + 1 : 0;
      expect(run * 0.01).toBeLessThanOrEqual(BLINK_TIME + 0.02);
    }
  });

  it('differs from person to person', () => {
    expect(blinks(sample(0.3, 0, 30))).not.toEqual(blinks(sample(2.9, 0, 30)));
  });
});

describe('gaze', () => {
  it('looks toward a player who is close and in front', () => {
    const left = gazeTarget({ x: 0.8, y: 0.3, z: 1.2 }, 0, 0.5);
    expect(left.yaw).toBeCloseTo(Math.atan2(0.8, 1.2), 5);
    expect(left.pitch).toBeGreaterThan(0.2);
    expect(gazeTarget({ x: -0.8, y: 0, z: 1.2 }, 0, 0.5).yaw).toBeLessThan(0);
  });

  it('ignores a player who is far away or behind them', () => {
    const far = gazeTarget({ x: 0, y: 0, z: NOTICE_RANGE + 1 }, 4, 0.5);
    const behind = gazeTarget({ x: 0, y: 0, z: -1 }, 4, 0.5);
    for (const g of [far, behind]) expect(Math.abs(g.yaw)).toBeLessThanOrEqual(0.4);
  });

  it('only glances up from typing now and then', () => {
    const player = { x: 0.9, y: 0.3, z: 1 };
    let looking = 0;
    for (let t = 0; t < GLANCE.every * 10; t += 0.1) if (gazeTarget(player, t, 1.2, true).yaw !== 0) looking++;
    const share = looking / (GLANCE.every * 100);
    expect(share).toBeCloseTo(GLANCE.for / GLANCE.every, 1);
    expect(gazeTarget(null, 3, 1.2, true)).toEqual({ yaw: 0, pitch: 0 });
  });

  it('looks at whoever is talking to them, even with the player close by', () => {
    const g = gazeTarget({ x: 0.5, y: 0.3, z: 1 }, 0, 0.5, false, { x: -1.5, y: 0, z: 1.5 });
    expect(g.yaw).toBeLessThan(-0.5);
  });

  it('turns the head only so far and lets the eyes do the rest', () => {
    const { head, eyes } = splitGaze({ yaw: 1.1, pitch: 0.5 });
    expect(Math.abs(head.yaw)).toBeLessThanOrEqual(HEAD_LIMIT.yaw);
    expect(Math.abs(head.pitch)).toBeLessThanOrEqual(HEAD_LIMIT.pitch);
    expect(Math.abs(eyes.yaw)).toBeLessThanOrEqual(EYE_LIMIT.yaw);
    expect(head.yaw + eyes.yaw).toBeCloseTo(1.1, 5);
    expect(eyesFor({ yaw: 2, pitch: 0 }, { yaw: 0, pitch: 0 }).yaw).toBe(EYE_LIMIT.yaw);
  });

  it('eases toward a target at the same rate whatever the frame rate', () => {
    let fast = 0;
    for (let i = 0; i < 60; i++) fast = ease(fast, 1, 1 / 60, 0.25);
    let slow = 0;
    for (let i = 0; i < 10; i++) slow = ease(slow, 1, 0.1, 0.25);
    expect(fast).toBeCloseTo(slow, 6);
  });
});
