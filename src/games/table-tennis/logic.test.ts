import { describe, expect, it } from 'vitest';
import { LENGTH, NET, addPoint, covers, heightAtNet, hit, inReach, predictX, serve, shot, stepBall, winner, type Rally, type StepResult } from './logic.ts';

/** Flies until someone can hit it or a point ends. */
function fly(rally: Rally, side: 'you' | 'them'): StepResult | 'reach' {
  for (let i = 0; i < 5000; i++) {
    if (inReach(rally, side)) return 'reach';
    const r = stepBall(rally);
    if (r.kind === 'point') return r;
  }
  throw new Error('ball never landed');
}

describe('table tennis', () => {
  it('every planned shot clears the net', () => {
    for (const pace of [0, 0.5, 1]) {
      for (const place of [-1, 0, 1]) {
        const b = shot({ x: 0, y: 0.15, z: -0.15 }, 'you', place, pace);
        expect(heightAtNet(b, b)).toBeGreaterThan(NET.height);
      }
    }
  });

  it('a serve bounces once on the far half and reaches the opponent', () => {
    const rally = serve('you', 0.3);
    expect(fly(rally, 'them')).toBe('reach');
    expect(rally.bounces).toBe(1);
    expect(rally.ball.z).toBeGreaterThan(LENGTH);
  });

  it('missing the ball gives the point to the hitter', () => {
    const rally = serve('them', -0.2);
    const r = fly(rally, 'you');
    expect(r).toBe('reach');
    // Nobody swings.
    let end: StepResult = { kind: 'flying' };
    while (end.kind === 'flying') end = stepBall(rally);
    expect(end).toMatchObject({ kind: 'point', to: 'them', why: 'missed' });
  });

  it('a paddle over the ball returns it to the other end', () => {
    const rally = serve('them', 0.4);
    expect(fly(rally, 'you')).toBe('reach');
    expect(covers(rally, rally.ball.x)).toBe(true);
    expect(covers(rally, rally.ball.x + 0.5)).toBe(false);
    const back = hit(rally, 'you', rally.ball.x, 0.6, 0);
    expect(fly(back, 'them')).toBe('reach');
    expect(Math.abs(predictX(hit(rally, 'you', rally.ball.x, 0.6, 0)) - back.ball.x)).toBeLessThan(0.05);
  });

  it('first to seven, win by two, serve swaps every two points', () => {
    let s = { you: 0, them: 0, server: 'you' as const } as { you: number; them: number; server: 'you' | 'them' };
    s = addPoint(s, 'you');
    expect(s.server).toBe('you');
    s = addPoint(s, 'them');
    expect(s.server).toBe('them');
    for (let i = 0; i < 5; i++) s = addPoint(addPoint(s, 'you'), 'them');
    expect(s).toMatchObject({ you: 6, them: 6 });
    expect(winner(s)).toBeNull();
    s = addPoint(s, 'you');
    expect(winner(s)).toBeNull();
    s = addPoint(s, 'you');
    expect(winner(s)).toBe('you');
  });
});
