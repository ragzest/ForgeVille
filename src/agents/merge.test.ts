import { describe, expect, it } from 'vitest';
import { blockedPaths, mergeBlockers, type MergeFacts } from './merge.ts';
import type { AgentTask } from './types.ts';
import { newTask } from './machine.ts';

const task: AgentTask = { ...newTask({ id: 'T-1', repo: 'a/b', title: 't', now: '2026-12-30T08:00:00Z' }), stage: 'merging', pr: 3, assignee: 'dev', reviewer: 'rev' };
const facts: MergeFacts = { testsPassed: true, approvedHead: true, checks: 'success', mergeable: true, changedPaths: ['src/a.ts'], base: 'main', defaultBranch: 'main' };

describe('merge gate', () => {
  it('allows a merge only when every check holds', () => {
    expect(mergeBlockers(task, facts)).toEqual([]);
    expect(mergeBlockers(task, { ...facts, checks: 'none' })).toEqual([]);
  });

  it.each([
    [{ testsPassed: false }, 'Tests did not pass in the worktree'],
    [{ approvedHead: false }, 'Reviewer has not approved the latest commit'],
    [{ checks: 'failure' as const }, 'GitHub checks failed'],
    [{ checks: 'pending' as const }, 'GitHub checks are still running'],
    [{ mergeable: false }, 'Pull request has conflicts'],
    [{ base: 'release' }, 'Pull request targets release, not main'],
    [{ changedPaths: [] }, 'Pull request changes nothing'],
    [{ changedPaths: ['src/a.ts', '.github/workflows/ci.yml'] }, 'Changes protected files: .github/workflows/ci.yml'],
  ])('blocks on %o', (patch, reason) => {
    expect(mergeBlockers(task, { ...facts, ...patch })).toEqual([reason]);
  });

  it('blocks self-review and unfinished tasks', () => {
    expect(mergeBlockers({ ...task, reviewer: 'dev' }, facts)).toEqual(['Reviewer is the author']);
    expect(mergeBlockers({ ...task, stage: 'reviewing' }, facts)).toEqual(['Task is reviewing, not ready to merge']);
  });

  it('knows the protected paths', () => {
    expect(blockedPaths(['./.github/workflows/x.yml', 'CODEOWNERS', '.github/ISSUE_TEMPLATE/a.md', 'src/.git-keep'])).toEqual(['./.github/workflows/x.yml', 'CODEOWNERS']);
  });
});
