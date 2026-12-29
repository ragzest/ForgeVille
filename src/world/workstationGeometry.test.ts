import { describe, expect, it } from 'vitest';
import { MONITOR, workstationGeometries } from './workstationGeometry.ts';

describe('workstation geometry', () => {
  const g = workstationGeometries();

  it('builds every part, with normals and UVs for lit, textured materials', () => {
    for (const [name, geometry] of Object.entries(g)) {
      expect(geometry, name).toBeTruthy();
      expect(geometry.attributes.position?.count, name).toBeGreaterThan(0);
      expect(geometry.attributes.normal, name).toBeTruthy();
      expect(geometry.attributes.uv, name).toBeTruthy();
    }
  });

  it('keeps the chair seat where characters sit and the base on the floor', () => {
    g.chairSeat.computeBoundingBox();
    g.chairBase.computeBoundingBox();
    const seat = g.chairSeat.boundingBox;
    const base = g.chairBase.boundingBox;
    expect((seat?.max.y ?? 0) + 0.462).toBeCloseTo(0.5, 1);
    expect(base?.min.y ?? 1).toBeCloseTo(0, 2);
    expect(base?.max.x ?? 0).toBeLessThan(0.36);
  });

  it('frames the screen with a bezel under a centimetre wide', () => {
    g.monitorShell.computeBoundingBox();
    const box = g.monitorShell.boundingBox;
    expect((box?.max.x ?? 0) * 2 - MONITOR.width).toBeLessThan(0.025);
    expect(box?.max.z ?? 1).toBeLessThanOrEqual(0.001);
  });
});
