import { describe, expect, it } from 'vitest';
import { RINGS, scoreAt, segmentAt } from './board.ts';
import { DARTS_PER_ROUND, NEW_DARTS, ROUNDS, callOut, land, steadiness, sway, throwDart } from './logic.ts';
import { rng } from '../paper-toss/logic.ts';

describe('dartboard scoring', () => {
  it('scores the bull and the outer bull', () => {
    expect(scoreAt(0, 0)).toEqual({ score: 50, label: 'Bull' });
    expect(scoreAt(10, 0).score).toBe(25);
  });

  it('20 is at the top, 6 on the right, 3 at the bottom, 11 on the left', () => {
    expect(scoreAt(0, 50).label).toBe('20');
    expect(scoreAt(50, 0).label).toBe('6');
    expect(scoreAt(0, -50).label).toBe('3');
    expect(scoreAt(-50, 0).label).toBe('11');
  });

  it('knows trebles, doubles, and misses', () => {
    expect(scoreAt(0, 103)).toEqual({ score: 60, label: 'T20' });
    expect(scoreAt(0, -166)).toEqual({ score: 6, label: 'D3' });
    expect(scoreAt(0, RINGS.doubleOut + 1).label).toBe('Miss');
  });

  it('segment boundaries fall half a segment either side of the top', () => {
    expect(segmentAt(0.15)).toBe(20);
    expect(segmentAt(0.17)).toBe(1);
    expect(segmentAt(-0.17)).toBe(5);
  });
});

describe('darts game', () => {
  it('steadying the hand shrinks the sway, then tires', () => {
    const t = 0.9;
    const wild = Math.hypot(sway(t).x, sway(t).y);
    const calm = Math.hypot(sway(t, 1).x, sway(t, 1).y);
    expect(calm).toBeLessThan(wild * 0.3);
    expect(steadiness(2)).toBe(1);
    expect(steadiness(4)).toBeLessThan(0.5);
  });

  it('scatter is small around the aim point', () => {
    const random = rng(5);
    for (let i = 0; i < 50; i++) {
      const p = land({ x: 0, y: 103 }, random);
      expect(Math.hypot(p.x, p.y - 103)).toBeLessThan(50);
    }
  });

  it('plays eight rounds of three darts and adds up', () => {
    let s = NEW_DARTS;
    for (let i = 0; i < ROUNDS * DARTS_PER_ROUND; i++) s = throwDart(s, { x: 0, y: 103 });
    expect(s.over).toBe(true);
    expect(s.total).toBe(ROUNDS * 180);
    expect(callOut(s)).toBe('One hundred and eighty!');
    expect(throwDart(s, { x: 0, y: 0 })).toBe(s);
  });
});
