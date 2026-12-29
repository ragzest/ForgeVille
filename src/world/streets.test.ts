import { describe, expect, it } from 'vitest';
import { towerLots, towerRect } from './city.ts';
import { FLOOR } from './layout.ts';
import { PLAZA, flatQuads, insideRect, laneDashes, pavementRects, roadRects, streetTrees } from './streets.ts';

const towers = towerLots();
const lots = towers.map(towerRect);
const trees = streetTrees(lots);

describe('towerLots', () => {
  it('places every tower off the streets and apart from the others', () => {
    expect(towers).toHaveLength(46);
    const streets = [...roadRects(), ...pavementRects()];
    for (const [i, t] of towers.entries()) {
      const r = towerRect(t);
      expect(streets.some((s) => r.minX < s.maxX && s.minX < r.maxX && r.minZ < s.maxZ && s.minZ < r.maxZ)).toBe(false);
      for (const other of towers.slice(i + 1)) expect(insideRect(other.x, other.z, towerRect(t), 1)).toBe(false);
    }
  });
});

describe('streetTrees', () => {
  it('is the same on every call', () => {
    expect(streetTrees(lots)).toEqual(trees);
  });

  it('keeps trees off roads, out of towers, and off the plaza and building', () => {
    expect(trees.length).toBeGreaterThan(80);
    for (const t of trees) {
      expect(roadRects().some((r) => insideRect(t.x, t.z, r))).toBe(false);
      expect(lots.some((r) => insideRect(t.x, t.z, r))).toBe(false);
      expect(insideRect(t.x, t.z, PLAZA)).toBe(false);
      expect(Math.abs(t.x) < FLOOR.width / 2 && Math.abs(t.z) < FLOOR.depth / 2).toBe(false);
    }
  });
});

describe('street surfaces', () => {
  it('merges quads into upward-facing triangles with metre UVs', () => {
    const g = flatQuads([{ minX: 0, maxX: 4, minZ: 0, maxZ: 2 }], 0.1, 2);
    expect(g.getAttribute('position').count).toBe(6);
    expect(g.getAttribute('normal').getY(0)).toBe(1);
    expect(g.getAttribute('uv').getX(1)).toBe(2);
  });

  it('keeps lane dashes out of the junctions', () => {
    const junctions = roadRects()
      .slice(0, 2)
      .flatMap((h) => roadRects().slice(2).map((v) => ({ minX: v.minX, maxX: v.maxX, minZ: h.minZ, maxZ: h.maxZ })));
    for (const d of laneDashes()) {
      const cx = (d.minX + d.maxX) / 2;
      const cz = (d.minZ + d.maxZ) / 2;
      expect(junctions.some((j) => insideRect(cx, cz, j))).toBe(false);
    }
  });
});
