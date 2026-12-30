import { describe, expect, it } from 'vitest';
import type { Portfolio } from '../office/portfolio.ts';
import { LANDMARKS, LIFT_ARRIVAL } from './layout.ts';
import { BOARD_TABLE, CEO_DESK, LOUNGE, RECEPTION_DESK, VIDEO_WALL_FOOTPRINT, missionControlColliders, wallModel } from './missionControl.ts';
import { isBlocked } from './player/movement.ts';

const counts = (n: number) => ({ backlog: n, ready: n, in_progress: n, in_review: n, done: n, blocked: 0 });

describe('mission control', () => {
  const colliders = missionControlColliders();

  it('lets the visitor step out of the lift and walk up to the video wall', () => {
    expect(isBlocked(LIFT_ARRIVAL.x, LIFT_ARRIVAL.z, colliders)).toBe(false);
    const lift = LANDMARKS.find((l) => l.id === 'elevator');
    if (!lift) throw new Error('no lift');
    expect(isBlocked(lift.approach.x, lift.approach.z, colliders)).toBe(false);
    const front = VIDEO_WALL_FOOTPRINT.center.x + 1.6;
    expect(isBlocked(front, VIDEO_WALL_FOOTPRINT.center.z + 2.4, colliders)).toBe(false);
  });

  it('keeps the visitor out of the furniture', () => {
    for (const at of [CEO_DESK.center, BOARD_TABLE.center, RECEPTION_DESK.center, LOUNGE.sofa, LOUNGE.table]) {
      expect(isBlocked(at.x, at.z, colliders)).toBe(true);
    }
  });

  it('paints one tile per project from the portfolio, and says where the data comes from', () => {
    const p: Portfolio = {
      mode: 'live',
      rows: [
        { projectId: 'a', name: 'Lantern', level: 1, repoSlug: 'me/lantern', repoUrl: null, sync: 'ok' as never, counts: counts(2), openPullRequests: 3, attention: null, sessions: { total: 2, working: 1 } },
        { projectId: 'b', name: 'Sprout', level: 2, repoSlug: null, repoUrl: null, sync: 'ok' as never, counts: { ...counts(1), blocked: 2 }, openPullRequests: 0, attention: '2 blocked', sessions: { total: 0, working: 0 } },
      ],
      totals: { ...counts(3), blocked: 2, openPullRequests: 3, projects: 2, sessions: 0, sessionsWorking: 0 },
    };
    const wall = wallModel(p);
    expect(wall.source).toBe('Live from GitHub');
    expect(wall.tiles.map((t) => [t.badge, t.name, t.repo, t.blocked])).toEqual([
      ['1', 'Lantern', 'me/lantern', 0],
      ['2', 'Sprout', null, 2],
    ]);
    expect(wall.totals).toEqual({ projects: 2, inProgress: 3, inReview: 3, blocked: 2, openPullRequests: 3 });
    expect(wallModel({ ...p, mode: 'demo' }).source).toBe('Simulated demo');
    // The owner's real coding sessions are counted on the wall (LS-04).
    expect(wallModel({ ...p, totals: { ...p.totals, sessions: 2, sessionsWorking: 1 } }).source).toBe('Live from GitHub · 2 coding sessions, 1 working');
  });
});
