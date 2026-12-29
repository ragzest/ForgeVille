import { describe, expect, it } from 'vitest';
import { buildOfficeState } from '../../office/officeState.ts';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { LIVE_PROJECT, LIVE_REPOS } from './liveFixture.ts';
import { assigneeLine, boardForLevel, boardKey, cardStatus, progress, taskColumnFor } from './officeBoard.ts';

const live = () => buildOfficeState({ simulated: buildScenario('agent-blocked'), projects: [LIVE_PROJECT], repos: LIVE_REPOS });

describe('office board', () => {
  it('shows a live project from GitHub, read-only, with its repo in the heading', () => {
    const board = boardForLevel(live(), 1, 'Workshop');
    expect(board.heading).toBe('Customer Portal · acme/portal');
    expect(board.editable).toBe(false);
    expect(board.syncTone).toBe('ok');
    expect(board.syncLabel).toMatch(/^Synced from GitHub/);
    const where = Object.fromEntries(board.columns.map((c) => [c.label, c.cards.map((k) => k.key)]));
    expect(where).toEqual({
      Backlog: ['#3'],
      Ready: ['#5'],
      'In Progress': ['#11'],
      'In Review': ['#1'],
      Done: ['#4'],
      Blocked: ['#2'],
    });
  });

  it('links the pull request and never invents a priority', () => {
    const cards = boardForLevel(live(), 1, 'Workshop').columns.flatMap((c) => c.cards);
    const auth = cards.find((c) => c.key === '#1');
    expect(auth?.pullRequest).toMatchObject({ number: 10, state: 'open', url: 'https://github.com/acme/portal/pull/10' });
    expect(auth?.priority).toBe('high');
    expect(cards.find((c) => c.key === '#3')?.priority).toBeNull();
    expect(cards.find((c) => c.key === '#5')?.priority).toBe('urgent');
    const backlog = cards.find((c) => c.key === '#3');
    const draft = cards.find((c) => c.key === '#11');
    if (!backlog || !draft) throw new Error('fixture');
    expect(assigneeLine(backlog)).toBe('Unassigned');
    expect(cardStatus(draft)).toBe('In Progress · Draft');
  });

  it('says when a floor is vacant, and can fall back to the first project', () => {
    const state = live();
    expect(boardForLevel(state, 3, 'Night Studio')).toMatchObject({ heading: 'Night Studio · vacant', project: null, editable: false });
    expect(boardForLevel(state, 3, 'Night Studio', true).project?.name).toBe('Customer Portal');
  });

  it('keeps the simulated demo editable and maps Done to merged', () => {
    const demo = buildOfficeState({ simulated: buildScenario('agent-blocked'), projects: [], repos: {} });
    const board = boardForLevel(demo, 1, 'Workshop');
    expect(board.editable).toBe(true);
    expect(board.syncLabel).toBe('Simulated');
    expect(taskColumnFor('done')).toBe('merged');
    expect(taskColumnFor('in_review')).toBe('in_review');
    expect(progress(board).label).toMatch(/^Done \d+ of \d+$/);
  });

  it('changes its key only when something shown changes', () => {
    const a = boardForLevel(live(), 1, 'Workshop');
    expect(boardKey(a)).toBe(boardKey(boardForLevel(live(), 1, 'Workshop')));
    const syncing = buildOfficeState({ simulated: buildScenario('agent-blocked'), projects: [LIVE_PROJECT], repos: { 'acme/portal': { status: 'loading', data: null } } });
    const b = boardForLevel(syncing, 1, 'Workshop');
    expect(b.syncLabel).toBe('Syncing with GitHub…');
    expect(boardKey(b)).not.toBe(boardKey(a));
  });
});
