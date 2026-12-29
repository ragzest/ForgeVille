import { describe, expect, it } from 'vitest';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { projectSnapshot } from '../../domain/index.ts';
import { ARTWORKS } from '../decor.ts';
import { MEETING_DISPLAY, WINDOWS } from '../layout.ts';
import { DIAGRAM_MAX, meetingRoomKey, meetingRoomModel } from './meetingRoom.ts';

const lantern = (id: Parameters<typeof buildScenario>[0]) => projectSnapshot(buildScenario(id), 'project-lantern');

describe('meeting room displays', () => {
  it('shows the room as free, with no invented agenda, when no event called a meeting', () => {
    const model = meetingRoomModel(lantern('feature-in-progress'));
    expect(model.agenda).toBeNull();
    expect(model.project).toBe('Lantern');
  });

  it("shows the agenda of the meeting a help request called, in the event's own words", () => {
    const model = meetingRoomModel(lantern('agent-blocked'));
    expect(model.agenda?.title).toBe('Unblock LN-4');
    expect(model.agenda?.taskLine).toBe('LN-4 · Offline cache for saved articles');
    expect(model.agenda?.attendees).toEqual(['Chen', 'Bruno']);
    expect(model.agenda?.note).toContain('Chen needs the LN-3 sync API');
    expect(model.agenda?.minutes).toBe(4);
  });

  it('counts sprint progress from the real task columns', () => {
    const s = lantern('successful-merge');
    const model = meetingRoomModel(s);
    expect(model.total).toBe(s.tasks.length);
    expect(model.done).toBe(s.tasks.filter((t) => t.column === 'merged').length);
    expect(model.progress.reduce((n, b) => n + b.count, 0)).toBe(model.total);
  });

  it('draws real dependencies of open work, and circles what the meeting is about', () => {
    const model = meetingRoomModel(lantern('agent-blocked'));
    const keys = model.diagram.nodes.map((n) => n.key);
    // LN-1 is merged, so it is not drawn; LN-2 and LN-3 depended on it only.
    expect(keys).not.toContain('LN-1');
    expect(model.diagram.edges).toContainEqual({ from: 'task-ln-3', to: 'task-ln-4' });
    const ln4 = model.diagram.nodes.find((n) => n.key === 'LN-4');
    const ln3 = model.diagram.nodes.find((n) => n.key === 'LN-3');
    expect(ln4?.focus).toBe(true);
    expect(ln3?.focus).toBe(true);
    expect(ln4?.status).toBe('Blocked');
    expect((ln4?.layer ?? 0) > (ln3?.layer ?? 0)).toBe(true);
    expect(model.diagram.nodes.length).toBeLessThanOrEqual(DIAGRAM_MAX);
  });

  it('repaints only when something drawn changes', () => {
    const a = meetingRoomKey(meetingRoomModel(lantern('agent-blocked')));
    expect(meetingRoomKey(meetingRoomModel(lantern('agent-blocked')))).toBe(a);
    expect(meetingRoomKey(meetingRoomModel(lantern('feature-in-progress')))).not.toBe(a);
  });

  it('hangs the display on solid wall, clear of the window and the art', () => {
    const half = MEETING_DISPLAY.width / 2;
    for (const w of WINDOWS.filter((w) => w.wall === 'south')) {
      expect(Math.abs(w.offset - MEETING_DISPLAY.x)).toBeGreaterThan(w.width / 2 + half);
    }
    for (const a of ARTWORKS.filter((a) => a.side === 'south')) {
      expect(Math.abs(a.along - MEETING_DISPLAY.x)).toBeGreaterThan(a.width / 2 + half);
    }
  });
});
