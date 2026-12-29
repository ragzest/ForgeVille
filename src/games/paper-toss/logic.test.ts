import { describe, expect, it } from 'vitest';
import { THROWS, afterThrow, launchVelocity, newGame, rng, setupFor, simulate, type Setup } from './logic.ts';

const calm: Setup = { level: 0, distance: 3, binX: 0, wind: 0 };

/** Searches power for a straight throw that scores. */
function goodPower(setup: Setup, aim = 0): number | null {
  for (let p = 0; p <= 1; p += 0.002) if (simulate(setup, aim, p).outcome === 'in') return p;
  return null;
}

describe('paper toss', () => {
  it('a straight throw at the right power lands in a calm bin', () => {
    const power = goodPower(calm);
    expect(power).not.toBeNull();
    const flight = simulate(calm, 0, power ?? 0);
    const end = flight.path[flight.path.length - 1];
    expect(Math.abs(end?.x ?? 9)).toBeLessThan(0.17);
  });

  it('too little power falls short and too much goes long', () => {
    expect(simulate(calm, 0, 0).outcome).toBe('short');
    expect(simulate(calm, 0, 1).outcome).toBe('long');
  });

  it('aiming far to one side misses wide', () => {
    const power = goodPower(calm) ?? 0.5;
    expect(simulate(calm, 1, power).outcome).toBe('wide');
  });

  it('the fan pushes the ball sideways', () => {
    const power = goodPower(calm) ?? 0.5;
    const blown = simulate({ ...calm, wind: 2 }, 0, power);
    const end = blown.path[blown.path.length - 1];
    expect(end?.x ?? 0).toBeGreaterThan(0.17);
  });

  it('every level can still be scored by allowing for the wind', () => {
    const random = rng(7);
    for (let level = 0; level < 9; level++) {
      const setup = setupFor(level, random);
      let found = false;
      for (let aim = -1; aim <= 1 && !found; aim += 0.02) found = goodPower(setup, aim) !== null;
      expect(found, `level ${String(level)}`).toBe(true);
    }
  });

  it('scores baskets, moves the bin back, and counts down throws', () => {
    const random = rng(1);
    let game = newGame(random);
    const start = game.setup.distance;
    game = afterThrow(game, 'in', random);
    expect(game.score).toBe(1);
    expect(game.setup.distance).toBeGreaterThan(start);
    game = afterThrow(game, 'in', random);
    expect(game.score).toBe(3);
    expect(game.streak).toBe(2);
    game = afterThrow(game, 'short', random);
    expect(game.streak).toBe(0);
    expect(game.throwsLeft).toBe(THROWS - 3);
  });

  it('launch speed grows with power', () => {
    expect(launchVelocity(0, 1).z).toBeGreaterThan(launchVelocity(0, 0).z);
    expect(launchVelocity(-1, 0.5).x).toBeLessThan(0);
  });
});
