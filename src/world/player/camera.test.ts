import { describe, expect, it } from 'vitest';
import { ORBIT_LIMITS, defaultOrbit, dragOrbit, easeFactor, eyeShot, glideLift, overviewShot, zoomOrbit } from './camera.ts';

describe('overview orbit', () => {
  it('starts as an angled three-quarter view, turned for portrait screens', () => {
    const wide = defaultOrbit(16 / 9);
    expect(wide.elevation).toBeGreaterThan(ORBIT_LIMITS.minElevation);
    expect(wide.elevation).toBeLessThan(Math.PI / 2 - 0.2);
    expect(defaultOrbit(0.6).azimuth).toBeCloseTo(Math.PI / 2);
  });

  it('keeps elevation and zoom inside their limits', () => {
    const o = defaultOrbit(1.6);
    expect(dragOrbit(o, 0, 10_000).elevation).toBe(ORBIT_LIMITS.maxElevation);
    expect(dragOrbit(o, 0, -10_000).elevation).toBe(ORBIT_LIMITS.minElevation);
    expect(zoomOrbit(o, 100_000).zoom).toBe(ORBIT_LIMITS.maxZoom);
    expect(zoomOrbit(o, -100_000).zoom).toBe(ORBIT_LIMITS.minZoom);
    expect(dragOrbit(o, 50, 0).azimuth).toBeLessThan(o.azimuth);
  });

  it('places the camera above the floor, looking down at its centre region', () => {
    const shot = overviewShot(defaultOrbit(1.6), 72, 1.6);
    expect(shot.position.y).toBeGreaterThan(8);
    expect(shot.target.y).toBe(0);
    expect(Math.hypot(shot.target.x, shot.target.z)).toBeLessThan(2);
    // From the south side: the camera sits at +z looking north.
    expect(shot.position.z).toBeGreaterThan(shot.target.z);
  });

  it('moves closer when zoomed in', () => {
    const o = defaultOrbit(1.6);
    const far = overviewShot(o, 72, 1.6).position.y;
    const near = overviewShot(zoomOrbit(o, -400), 72, 1.6).position.y;
    expect(near).toBeLessThan(far);
  });
});

describe('eye shot', () => {
  it('looks the way the player faces', () => {
    const north = eyeShot({ x: 1, z: 2, yaw: 0, pitch: 0 }, 1.6);
    expect(north.position).toEqual({ x: 1, y: 1.6, z: 2 });
    expect(north.target.z).toBeCloseTo(1);
    expect(north.target.x).toBeCloseTo(1);
    const west = eyeShot({ x: 0, z: 0, yaw: Math.PI / 2, pitch: 0 }, 1.6);
    expect(west.target.x).toBeCloseTo(-1);
    const down = eyeShot({ x: 0, z: 0, yaw: 0, pitch: -0.5 }, 1.6);
    expect(down.target.y).toBeLessThan(1.6);
  });
});

describe('easing', () => {
  it('snaps with no time constant and closes more of the gap on longer frames', () => {
    expect(easeFactor(0.016, 0)).toBe(1);
    expect(easeFactor(0.033, 0.3)).toBeGreaterThan(easeFactor(0.016, 0.3));
    expect(easeFactor(0.016, 0.3)).toBeGreaterThan(0);
    expect(easeFactor(-1, 0.3)).toBe(0);
  });

  it('lifts the camera only while far from the destination, up to a cap', () => {
    expect(glideLift(0)).toBe(0);
    expect(glideLift(2)).toBeGreaterThan(0);
    expect(glideLift(100)).toBe(1.4);
  });
});
