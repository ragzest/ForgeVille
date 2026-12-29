import { describe, expect, it } from 'vitest';
import { FLOORS } from './building.ts';
import { ARTWORKS, CLOCKS, DESK_DECOR, floorDecorProps, onWall, type WallPiece } from './decor.ts';
import { batchParts } from './instancing.ts';
import { DECOR_FOOTPRINTS, DESK, DESK_SLOTS, LANDMARKS, PLAYER_SPAWN, WINDOWS, playerColliders, wallLength } from './layout.ts';
import { themeMaterials } from './materials.ts';
import { PLAYER_RADIUS, isBlocked } from './player/movement.ts';

const floor = FLOORS[0];
if (!floor) throw new Error('No floors');
const materials = themeMaterials(floor.theme);

const span = (p: WallPiece) => ({ from: p.along - p.width / 2, to: p.along + p.width / 2 });
const overlaps = (a: { from: number; to: number }, b: { from: number; to: number }) => a.from < b.to && b.from < a.to;

describe('wall decor', () => {
  const pieces = [...ARTWORKS, ...CLOCKS];

  it('hangs on solid wall, never across a window', () => {
    for (const piece of pieces) {
      for (const w of WINDOWS.filter((win) => win.wall === piece.side)) {
        expect(overlaps(span(piece), { from: w.offset - w.width / 2, to: w.offset + w.width / 2 }), `${piece.side} ${String(piece.along)}`).toBe(false);
      }
      const half = wallLength(piece.side) / 2;
      expect(Math.abs(piece.along) + piece.width / 2).toBeLessThan(half);
      expect(piece.y + piece.height / 2).toBeLessThan(3);
    }
  });

  it('keeps clear of the Kanban board', () => {
    const board = LANDMARKS.find((l) => l.id === 'board');
    if (!board) throw new Error('No board');
    const boardSpan = { from: board.footprint.center.z - board.footprint.depth / 2, to: board.footprint.center.z + board.footprint.depth / 2 };
    for (const piece of pieces.filter((p) => p.side === 'west')) expect(overlaps(span(piece), boardSpan)).toBe(false);
  });

  it('faces into the room from each wall', () => {
    expect(onWall('north', 0, 1).position[2]).toBeLessThan(0);
    expect(onWall('south', 0, 1).rotationY).toBeCloseTo(Math.PI);
    expect(onWall('west', 0, 1).rotationY).toBeCloseTo(Math.PI / 2);
    expect(onWall('east', 0, 1).rotationY).toBeCloseTo(-Math.PI / 2);
  });
});

describe('floor-standing decor', () => {
  it('leaves the player spawn free and blocks walking through it', () => {
    expect(isBlocked(PLAYER_SPAWN.x, PLAYER_SPAWN.z, playerColliders())).toBe(false);
    for (const f of Object.values(DECOR_FOOTPRINTS)) {
      expect(isBlocked(f.center.x, f.center.z, playerColliders())).toBe(true);
    }
  });

  it('sits inside the floor', () => {
    for (const f of Object.values(DECOR_FOOTPRINTS)) {
      expect(Math.abs(f.center.x) + f.width / 2).toBeLessThanOrEqual(12);
      expect(Math.abs(f.center.z) + f.depth / 2).toBeLessThanOrEqual(8);
    }
    expect(PLAYER_RADIUS).toBeGreaterThan(0);
  });
});

describe('desk decor', () => {
  it('stays on the desk top', () => {
    for (const o of Object.values(DESK_DECOR)) {
      expect(Math.abs(o.x)).toBeLessThan(DESK.width / 2 - 0.1);
      expect(Math.abs(o.z)).toBeLessThan(DESK.depth / 2);
    }
  });
});

describe('floorDecorProps', () => {
  it('is the same on every call', () => {
    const a = floorDecorProps(materials, DESK_SLOTS);
    const b = floorDecorProps(materials, DESK_SLOTS);
    expect(a.map((p) => p.placement)).toEqual(b.map((p) => p.placement));
  });

  it('draws in a few dozen instanced meshes', () => {
    const props = floorDecorProps(materials, DESK_SLOTS);
    const parts = props.reduce((n, p) => n + p.parts.length, 0);
    const batches = batchParts(props, true);
    expect(parts).toBeGreaterThan(120);
    expect(batches.length).toBeLessThanOrEqual(45);
  });
});
