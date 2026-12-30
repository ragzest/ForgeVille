import type { AgentTask } from './types.ts';

/**
 * Paths an agent's pull request may never change. Workflows and repo settings
 * could weaken the very checks that guard the merge.
 */
export const BLOCKED_PATHS: readonly RegExp[] = [
  /^\.github\/workflows\//,
  /^\.github\/actions\//,
  /^\.github\/CODEOWNERS$/,
  /^CODEOWNERS$/,
  /^docs\/CODEOWNERS$/,
  /^\.forgeville\//,
  /^\.git(\/|$)/,
];

export function blockedPaths(paths: readonly string[]): string[] {
  return paths.filter((p) => BLOCKED_PATHS.some((re) => re.test(p.replace(/^\.\//, ''))));
}

/** What the helper knows about the pull request just before merging. */
export interface MergeFacts {
  readonly testsPassed: boolean;
  /** The latest review by the reviewer agent approves this head commit. */
  readonly approvedHead: boolean;
  /** GitHub's combined checks for the head commit. `none` = the repo has no checks. */
  readonly checks: 'success' | 'failure' | 'pending' | 'none';
  /** GitHub says the PR merges cleanly into the base branch. */
  readonly mergeable: boolean;
  readonly changedPaths: readonly string[];
  /** Base branch of the pull request. */
  readonly base: string;
  /** The repo's default branch. */
  readonly defaultBranch: string;
}

/**
 * Every reason the helper may not merge yet. Empty means it may. All must
 * hold; nothing in a task, a comment or an agent's reply can skip one.
 */
export function mergeBlockers(task: AgentTask, facts: MergeFacts): string[] {
  const out: string[] = [];
  if (task.stage !== 'merging') out.push(`Task is ${task.stage}, not ready to merge`);
  if (task.pr === null) out.push('No pull request');
  if (!task.reviewer) out.push('No reviewer');
  else if (task.reviewer === task.assignee) out.push('Reviewer is the author');
  if (!facts.testsPassed) out.push('Tests did not pass in the worktree');
  if (!facts.approvedHead) out.push('Reviewer has not approved the latest commit');
  if (facts.checks === 'failure') out.push('GitHub checks failed');
  if (facts.checks === 'pending') out.push('GitHub checks are still running');
  if (!facts.mergeable) out.push('Pull request has conflicts');
  if (facts.base !== facts.defaultBranch) out.push(`Pull request targets ${facts.base}, not ${facts.defaultBranch}`);
  const blocked = blockedPaths(facts.changedPaths);
  if (blocked.length) out.push(`Changes protected files: ${blocked.join(', ')}`);
  if (facts.changedPaths.length === 0) out.push('Pull request changes nothing');
  return out;
}
