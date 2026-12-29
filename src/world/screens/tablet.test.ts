import { describe, expect, it } from 'vitest';
import type { Tablet } from '../../office/officeState.ts';
import { tabletFace } from './tablet.ts';

const base: Tablet = {
  name: 'Ada',
  role: 'Frontend engineer',
  project: 'Shop',
  status: 'working',
  statusLabel: 'Working',
  activity: 'Writing tests',
  task: { key: 'FV-3', title: 'Add-to-list button', url: null },
  stage: { step: 3, of: 5, label: 'In Progress' },
  pullRequest: null,
  source: 'simulated',
};

describe('tabletFace', () => {
  it('shows the task, stage and status from the office state', () => {
    const face = tabletFace(base);
    expect(face.task).toBe('FV-3 · Add-to-list button');
    expect(face.stage).toEqual({ step: 3, of: 5, label: 'In Progress' });
    expect(face.status.text).toBe('Working');
    expect(face.source).toBe('SIMULATED');
  });

  it('says plainly when there is no assignment', () => {
    const face = tabletFace({ ...base, status: 'available', statusLabel: 'Available', task: null, stage: null, activity: 'No current assignment' });
    expect(face.hasTask).toBe(false);
    expect(face.task).toBe('Current assignment: none');
    expect(face.stage).toBeNull();
  });

  it('invents nothing for a desk the office state does not know', () => {
    const face = tabletFace(null, 'Bo');
    expect(face.name).toBe('Bo');
    expect(face.status.text).toBe('No status');
    expect(face.hasTask).toBe(false);
    expect(face.source).toBe('');
  });

  it('names a pull request and real data', () => {
    const face = tabletFace({ ...base, source: 'github', pullRequest: { number: 7, title: 'x', state: 'open', url: null, author: null } });
    expect(face.pullRequest).toBe('PR #7 · open');
    expect(face.source).toBe('GITHUB');
  });

  it('changes its key when what it shows changes', () => {
    expect(tabletFace(base).key).not.toBe(tabletFace({ ...base, activity: 'Reading the spec' }).key);
  });
});
