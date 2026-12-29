import { describe, expect, it } from 'vitest';
import { CHAT_SPOT, COFFEE_SPOT } from './characters/errands.ts';
import {
  FLOOR,
  GLASS_PARTITIONS,
  LANDMARKS,
  LIFT_BANK,
  LIFT_DOOR,
  LIFT_DOORS_X,
  ZONES,
  partitionBox,
  playerColliders,
  wallPieces,
} from './layout.ts';
import { DOOR_SECONDS, LIFT_SENSOR_RANGE, liftDoorTarget, liftSensor, stepDoor } from './lifts.ts';
import { PLAYER_RADIUS, isBlocked } from './player/movement.ts';

describe('lift doors', () => {
  it('open for a visitor walking up to them and stay shut otherwise', () => {
    const sensor = liftSensor(0);
    expect(liftDoorTarget(0, { x: sensor.x, z: sensor.z - 1 }, { view: 'walk' })).toBe(1);
    expect(liftDoorTarget(0, { x: sensor.x, z: sensor.z - LIFT_SENSOR_RANGE - 0.5 }, { view: 'walk' })).toBe(0);
    // From above, nobody is standing in the lobby.
    expect(liftDoorTarget(0, { x: sensor.x, z: sensor.z - 1 }, { view: 'overview' })).toBe(0);
  });

  it('slide at a steady pace and never overshoot', () => {
    let open = 0;
    for (let i = 0; i < 10; i++) open = stepDoor(open, 1, DOOR_SECONDS / 10);
    expect(open).toBeCloseTo(1, 5);
    expect(stepDoor(1, 1, 0.5)).toBe(1);
    expect(stepDoor(0.05, 0, 0.5)).toBe(0);
    // A long frame (tab in the background) moves the door at most a little.
    expect(stepDoor(0, 1, 5)).toBeLessThan(0.2);
  });
});

describe('lift lobby', () => {
  it('cuts a door opening in the south wall for every lift, inside the stone portal', () => {
    const lintels = wallPieces('south').filter((p) => p.bottom === LIFT_DOOR.height);
    expect(lintels).toHaveLength(LIFT_DOORS_X.length);
    for (const x of LIFT_DOORS_X) {
      expect(x - LIFT_DOOR.width / 2).toBeGreaterThan(LIFT_BANK.center - LIFT_BANK.width / 2);
      expect(x + LIFT_DOOR.width / 2).toBeLessThan(LIFT_BANK.center + LIFT_BANK.width / 2);
    }
  });

  it('leaves the lift approach open to walk to', () => {
    const lift = LANDMARKS.find((l) => l.id === 'elevator');
    if (!lift) throw new Error('no lift');
    expect(isBlocked(lift.approach.x, lift.approach.z, playerColliders())).toBe(false);
  });
});

describe('glass partitions', () => {
  const boxes = GLASS_PARTITIONS.map(partitionBox);
  const inside = (b: (typeof boxes)[number], p: { x: number; z: number }, pad = 0) =>
    p.x > b.minX - pad && p.x < b.maxX + pad && p.z > b.minZ - pad && p.z < b.maxZ + pad;

  it('stand on the floor', () => {
    for (const b of boxes) {
      expect(b.minX).toBeGreaterThanOrEqual(-FLOOR.width / 2 - 0.1);
      expect(b.maxX).toBeLessThanOrEqual(FLOOR.width / 2 + 0.1);
      expect(b.minZ).toBeGreaterThanOrEqual(-FLOOR.depth / 2 - 0.1);
      expect(b.maxZ).toBeLessThanOrEqual(FLOOR.depth / 2 + 0.1);
    }
  });

  it('keep clear of every zone anchor, landmark approach, and agent errand spot', () => {
    const spots = [...ZONES.map((z) => z.anchor), ...LANDMARKS.map((l) => l.approach), CHAT_SPOT, COFFEE_SPOT];
    for (const b of boxes) for (const p of spots) expect(inside(b, p, PLAYER_RADIUS + 0.1), JSON.stringify(p)).toBe(false);
  });

  it('leave a doorway into the meeting room and the QA lab', () => {
    const colliders = playerColliders();
    // Meeting room doorway, between its north and east glass.
    expect(isBlocked(-5.6, 3.4, colliders)).toBe(false);
    // QA lab doorway, facing the QA screen.
    expect(isBlocked(8.5, -2.6, colliders)).toBe(false);
  });
});
