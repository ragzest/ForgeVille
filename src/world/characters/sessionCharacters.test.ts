import { describe, expect, it } from 'vitest';
import { buildScenario } from '../../services/mock/index.ts';
import { buildOfficeState } from '../../office/officeState.ts';
import type { LiveFeed } from '../../live/store.ts';
import { liveTeam } from '../liveFloor.ts';
import { YOUR_TURN_LOOK, sessionCharacters } from './models.ts';

const now = '2026-12-30T05:10:00.000Z';
const session = (id: string, lastActivityAt: string, kind: 'reply' | 'command') => ({
  meta: { id, cli: 'claude' as const, cwd: '~/portal', branch: id, model: null, repo: 'acme/portal', cliVersion: null },
  lastActivityAt,
  steps: [{ at: lastActivityAt, kind, text: 'x' }],
});
const feed: LiveFeed = {
  version: 1,
  generatedAt: now,
  sessions: [session('busy', '2026-12-30T05:09:58.000Z', 'command'), session('asks', '2026-12-30T05:08:00.000Z', 'reply'), session('rest', '2026-12-30T04:00:00.000Z', 'command')],
};

describe('sessionCharacters', () => {
  const office = buildOfficeState({
    simulated: buildScenario('feature-in-progress'),
    projects: [{ id: 'p', name: 'Portal', description: '', repo: { owner: 'acme', name: 'portal' }, floor: 1, createdAt: now }],
    repos: {},
    sessions: feed,
  });
  const project = office.projects[0];
  if (!project) throw new Error('no project');

  it('seats one person per real session, typing, waiting on the owner, or resting', () => {
    const cast = sessionCharacters(liveTeam(project), project.desks, false);
    expect(cast.map((c) => [c.agentId, c.look.pose, c.look.label])).toEqual([
      ['cli:busy', 'typing', ''],
      ['cli:asks', 'leaning-back', 'Your turn'],
      ['cli:rest', 'leaning-back', ''],
    ]);
    expect(cast.every((c) => c.errand === null && c.meeting === null && c.confetti === null)).toBe(true);
    expect(cast[1]?.look).toEqual(YOUR_TURN_LOOK);
  });

  it('keeps still under reduced motion', () => {
    expect(sessionCharacters(liveTeam(project), project.desks, true).every((c) => c.look.motion === 'none')).toBe(true);
  });
});
