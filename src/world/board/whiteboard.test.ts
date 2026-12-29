import { describe, expect, it } from 'vitest';
import { TASK_COLUMNS } from '../../domain/index.ts';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { boardColumns } from '../screens/board.ts';
import { MARKER_INK, NOTE_PAPER, avatarColor, initials, noteJitter, sprintProgress, wrapTitle } from './whiteboard.ts';

describe('realistic whiteboard layout', () => {
  it('has marker ink and note paper for every column', () => {
    for (const c of TASK_COLUMNS) {
      expect(MARKER_INK[c]).toMatch(/^#[0-9a-f]{6}$/);
      expect(NOTE_PAPER[c]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('counts shipped work as merged cards over all cards', () => {
    const progress = sprintProgress(boardColumns(buildScenario('agent-blocked')));
    expect(progress.total).toBeGreaterThan(0);
    expect(progress.label).toBe(`Shipped ${String(progress.shipped)} of ${String(progress.total)}`);
    expect(progress.ratio).toBeCloseTo(progress.shipped / progress.total);
    expect(sprintProgress([])).toEqual({ shipped: 0, total: 0, ratio: 0, label: 'No tasks yet' });
  });

  it('gives initials, with a question mark for unassigned', () => {
    expect(initials('Ada')).toBe('A');
    expect(initials('Grace Hopper')).toBe('GH');
    expect(initials('Unassigned')).toBe('?');
  });

  it('sticks each note on at a small, stable angle', () => {
    const a = noteJitter('task-1');
    expect(noteJitter('task-1')).toEqual(a);
    expect(Math.abs(a.tilt)).toBeLessThanOrEqual(0.035);
    expect(Math.abs(a.dx)).toBeLessThanOrEqual(6);
    expect(avatarColor('Ada')).toBe(avatarColor('Ada'));
  });

  it('wraps a title into two lines and ends a cut one with an ellipsis', () => {
    const fits = (t: string) => t.length <= 10;
    expect(wrapTitle('Short', fits)).toEqual(['Short']);
    expect(wrapTitle('Sync API for saved', fits)).toEqual(['Sync API', 'for saved']);
    const cut = wrapTitle('Offline cache for saved articles', fits);
    expect(cut).toHaveLength(2);
    expect(cut[1]?.endsWith('…')).toBe(true);
    expect(cut.every(fits)).toBe(true);
  });
});
