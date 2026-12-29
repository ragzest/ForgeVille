import { describe, expect, it } from 'vitest';
import { DECOR_FOOTPRINTS, GLASS_PARTITIONS, LANDMARKS, MEETING_CHAIRS, MEETING_TABLE, MEETING_WHITEBOARD, type Footprint } from './layout.ts';
import { GAME_SPOTS } from '../games/catalog.ts';
import { findRoute } from './characters/routes.ts';

const rect = (f: Footprint) => ({ minX: f.center.x - f.width / 2, maxX: f.center.x + f.width / 2, minZ: f.center.z - f.depth / 2, maxZ: f.center.z + f.depth / 2 });
const overlaps = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) => a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;

/** The meeting room: west of its east glass and south of its north glass. */
const room = { minX: -12, maxX: -4.9, minZ: 3.4, maxZ: 8 };

describe('meeting room furniture', () => {
  const { meetingCredenza, lockerTree } = DECOR_FOOTPRINTS;

  it('seats eight round the table, every chair inside the room', () => {
    expect(MEETING_CHAIRS).toHaveLength(MEETING_TABLE.chairs);
    for (const c of MEETING_CHAIRS) {
      expect(c.x > room.minX + 0.3 && c.x < room.maxX - 0.3 && c.z > room.minZ + 0.3 && c.z < room.maxZ - 0.3).toBe(true);
    }
  });

  it('keeps the credenza inside the room, clear of the chairs and the whiteboard', () => {
    for (const f of [meetingCredenza]) {
      const r = rect(f);
      expect(r.minX > room.minX && r.maxX < room.maxX && r.minZ > room.minZ && r.maxZ < room.maxZ).toBe(true);
      for (const c of MEETING_CHAIRS) expect(overlaps(r, rect({ center: c, width: 0.6, depth: 0.6 }))).toBe(false);
      expect(overlaps(r, rect({ center: MEETING_WHITEBOARD.center, width: 1.1, depth: 1.1 }))).toBe(false);
    }
  });

  it('reaches every chair from the doorway', () => {
    for (const c of MEETING_CHAIRS) expect(findRoute({ x: -5.6, z: 4.1 }, c.approach), `${String(c.x)},${String(c.z)}`).not.toBeNull();
  });

  it('keeps the planters off the glass, the games and the landmarks', () => {
    for (const f of [meetingCredenza, lockerTree]) {
      for (const g of GAME_SPOTS) expect(overlaps(rect(f), rect(g.footprint)), g.id).toBe(false);
      for (const l of LANDMARKS) expect(overlaps(rect(f), rect(l.footprint)), l.id).toBe(false);
    }
    for (const p of GLASS_PARTITIONS) {
      const minX = Math.min(p.from.x, p.to.x), maxX = Math.max(p.from.x, p.to.x), minZ = Math.min(p.from.z, p.to.z), maxZ = Math.max(p.from.z, p.to.z);
      expect(overlaps(rect(lockerTree), { minX: minX - 0.1, maxX: maxX + 0.1, minZ: minZ - 0.1, maxZ: maxZ + 0.1 }), p.id).toBe(false);
    }
  });

  it('still lets agents walk from the room door to the lockers and the kitchen', () => {
    expect(findRoute({ x: -5.6, z: 2.8 }, { x: -3.6, z: 7.1 })).not.toBeNull();
    expect(findRoute({ x: -5.6, z: 2.8 }, { x: 1.2, z: 6.84 })).not.toBeNull();
  });
});
