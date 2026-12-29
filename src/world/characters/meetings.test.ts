import { describe, expect, it } from 'vitest';
import { advanceClock, appendEvent, requestChanges, type WorkflowSnapshot } from '../../domain/index.ts';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { DECOR_FOOTPRINTS, DESK_SLOTS, GLASS_PARTITIONS, MEETING_TABLE, PLANTS, partitionBox, type Point2 } from '../layout.ts';
import type { Box2 } from '../player/movement.ts';
import { alongPath, pathLength, rejoin, seatOf, walkPace, WALK_SPEED } from './errands.ts';
import { attendeeSeat, CHAIR_ORDER, MEETING_MS, meetingRoute, roomMeeting } from './meetings.ts';
import { characterModels } from './models.ts';

describe('meetings from workflow events', () => {
  it('has no meeting when no event calls one', () => {
    for (const id of ['feature-in-progress', 'review-and-qa-pass', 'qa-failure', 'successful-merge'] as const) {
      expect(roomMeeting(buildScenario(id)), id).toBeNull();
    }
  });

  it("brings a blocked agent together with whoever owns the work they're waiting on", () => {
    const meeting = roomMeeting(buildScenario('agent-blocked'));
    expect(meeting?.kind).toBe('unblock');
    expect(meeting?.title).toBe('Unblock LN-4');
    // Chen asked for help; LN-4 depends on LN-3, which Bruno is on.
    expect(meeting?.attendees).toEqual(['agent-chen', 'agent-bruno']);
    expect(meeting?.note).toContain('Chen needs the LN-3 sync API');
  });

  it('ends when the meeting time is up, or when the task is no longer blocked', () => {
    const blocked = buildScenario('agent-blocked');
    expect(roomMeeting(advanceClock(blocked, MEETING_MS / 60_000))).toBeNull();
    const unblocked: WorkflowSnapshot = {
      ...blocked,
      tasks: blocked.tasks.map((t) => (t.id === 'task-ln-4' ? { ...t, column: 'in_progress', blockedFrom: null } : t)),
    };
    expect(roomMeeting(unblocked)).toBeNull();
  });

  it('seats the author and the reviewer together when changes are requested on an open pull request', () => {
    const result = requestChanges(buildScenario('review-and-qa-pass'), 'pr-2');
    expect(result.ok).toBe(true);
    const meeting = roomMeeting(result.snapshot);
    expect(meeting?.kind).toBe('review');
    expect(meeting?.attendees).toEqual(['agent-ada', 'agent-fern']);
  });

  it('never invents attendees: a help request with no one to ask is not a meeting', () => {
    const s = buildScenario('feature-in-progress');
    // LN-5 depends on nothing.
    const asked = appendEvent(
      { ...s, tasks: s.tasks.map((t) => (t.id === 'task-ln-5' ? { ...t, column: 'blocked', blockedFrom: 'in_progress' } : t)) },
      'help_requested',
      'Dara needs a hand.',
      { agentId: 'agent-dara', taskId: 'task-ln-5' },
    );
    expect(roomMeeting(asked)).toBeNull();
  });

  it("only seats this floor's team", () => {
    const s = buildScenario('agent-blocked');
    expect(roomMeeting(s, ['agent-chen', 'agent-ada'])).toBeNull();
  });

  it('gives attendees a meeting seat and no errand; everyone else stays at their desk', () => {
    const models = characterModels(buildScenario('agent-blocked'), false);
    const chen = models.find((m) => m.agentId === 'agent-chen');
    const bruno = models.find((m) => m.agentId === 'agent-bruno');
    expect(chen?.meeting?.seat.chair).toBe(CHAIR_ORDER[0]);
    expect(bruno?.meeting?.seat.chair).toBe(CHAIR_ORDER[1]);
    expect(chen?.errand).toBeNull();
    expect(models.filter((m) => m.meeting).map((m) => m.agentId).sort()).toEqual(['agent-bruno', 'agent-chen']);
  });
});

const inBox = (p: Point2, b: Box2) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ;

describe('getting to the meeting', () => {
  it('seats everyone round the table, facing its centre, on distinct chairs', () => {
    const seats = CHAIR_ORDER.map((_, i) => attendeeSeat(i));
    expect(new Set(seats.map((s) => s.chair)).size).toBe(MEETING_TABLE.chairs);
    const { center, length, width } = MEETING_TABLE;
    for (const seat of seats) {
      // Just outside the table's edge, at a side or an end.
      const dx = Math.abs(seat.position.x - center.x) - length / 2;
      const dz = Math.abs(seat.position.z - center.z) - width / 2;
      const gap = Math.max(dx, dz);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThan(0.5);
      const d = Math.hypot(seat.position.x - center.x, seat.position.z - center.z);
      // Facing the table: one step forward brings them closer to its centre.
      const ahead = { x: seat.position.x - Math.sin(seat.yaw) * 0.1, z: seat.position.z - Math.cos(seat.yaw) * 0.1 };
      expect(Math.hypot(ahead.x - center.x, ahead.z - center.z)).toBeLessThan(d);
    }
  });

  it('walks from every desk through the doorway, never through glass, plants, or desks', () => {
    const solid = [...GLASS_PARTITIONS.map(partitionBox), ...Object.values(DECOR_FOOTPRINTS).map((f) => ({ minX: f.center.x - f.width / 2, maxX: f.center.x + f.width / 2, minZ: f.center.z - f.depth / 2, maxZ: f.center.z + f.depth / 2 })), ...PLANTS.map((p) => ({ minX: p.x - 0.3, maxX: p.x + 0.3, minZ: p.z - 0.3, maxZ: p.z + 0.3 }))];
    const desks = DESK_SLOTS.map((s) => ({ minX: s.x - 0.8, maxX: s.x + 0.8, minZ: s.z - 0.4, maxZ: s.z + 0.4 }));
    for (const slot of DESK_SLOTS) {
      for (let i = 0; i < MEETING_TABLE.chairs; i++) {
        const seat = attendeeSeat(i);
        const route = meetingRoute(slot, seat);
        expect(route[0]).toEqual(seatOf(slot));
        expect(route[route.length - 1]).toEqual(seat.position);
        const length = pathLength(route);
        for (let d = 0; d <= length; d += 0.05) {
          const p = alongPath(route, d).position;
          const where = `${String(slot.x)},${String(slot.z)} to chair ${String(seat.chair)} at ${p.x.toFixed(2)},${p.z.toFixed(2)}`;
          expect(solid.some((b) => inBox(p, b)), where).toBe(false);
          expect(desks.some((b) => inBox(p, b)), where).toBe(false);
        }
      }
    }
  });
});

describe('walking', () => {
  it('rejoins a route from wherever the person stands', () => {
    const route = [{ x: 0, z: 0 }, { x: 0, z: 4 }, { x: 4, z: 4 }];
    expect(rejoin(route, { x: 0.2, z: 3.8 })).toEqual([{ x: 0.2, z: 3.8 }, { x: 0, z: 4 }, { x: 4, z: 4 }]);
  });

  it('gives each person a pace of their own, close to a normal walk', () => {
    const paces = ['agent-ada', 'agent-bruno', 'agent-chen', 'agent-dara', 'agent-eli'].map(walkPace);
    expect(new Set(paces.map((p) => p.toFixed(3))).size).toBe(paces.length);
    for (const p of paces) {
      expect(p).toBeGreaterThan(WALK_SPEED * 0.85);
      expect(p).toBeLessThan(WALK_SPEED * 1.17);
    }
  });
});
