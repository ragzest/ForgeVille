import { describe, expect, it } from 'vitest';
import { createClaudeCodeReader } from './claudeCode.ts';
import { createCodexReader } from './codex.ts';
import { claudeCodeLines } from './fixtures/claudeCode.ts';
import { codexLines } from './fixtures/codex.ts';
import { MASK } from './redact.ts';
import { repoFromRemote } from './steps.ts';
import type { LiveStep, SessionLineReader } from './types.ts';

const opts = { home: '/Users/sam', fallbackId: 'file-id' };

function readAll(reader: SessionLineReader, lines: readonly string[]): LiveStep[] {
  return lines.flatMap((l) => reader.push(l));
}

const brief = (steps: LiveStep[]) => steps.map((s) => (s.ok === undefined ? `${s.kind}: ${s.text}` : `${s.kind}: ${s.text} (${s.ok ? 'ok' : 'failed'})`));

describe('Claude Code reader', () => {
  const reader = createClaudeCodeReader(opts);
  const steps = readAll(reader, claudeCodeLines);

  it('turns the session into short steps, in order', () => {
    expect(brief(steps)).toEqual([
      `prompt: The lift test is flaky, fix it. My token is ${MASK}`,
      "reply: I'll look at the lift test first.",
      'read: src/world/lift.test.ts',
      'edit: src/world/lift.ts',
      'command: npm test -- src/world/lift.test.ts',
      'result: Failed (exit 1) (failed)',
      'command: npm test -- src/world/lift.test.ts',
      'result: Done (ok)',
      'plan: Updated todos (1/2 done)',
      'tool: github · create_issue',
      'search: liftDoor',
      'reply: Fixed it:\n\n[code]\n\nThe test passes now.',
      'prompt: /clear',
      'note: Interrupted by user',
    ]);
  });

  it('reads the session header', () => {
    expect(reader.meta()).toEqual({
      id: 'c0ffee00-1111-2222-3333-444455556666',
      cli: 'claude',
      cwd: '~/code/forgeville',
      branch: 'fix-lift',
      model: 'claude-opus-5-5',
      repo: null,
      cliVersion: '2.1.0',
    });
  });

  it('never lets code, output, thinking or sub-agents through', () => {
    const all = JSON.stringify(steps);
    for (const s of ['OLD CODE', 'NEW CODE', 'FILE BODY', 'secretThing', 'SECRET OUTPUT', 'private reasoning', 'SUB-AGENT', 'await door', 'ghp_', '/Users/sam']) {
      expect(all).not.toContain(s);
    }
  });
});

describe('Codex reader', () => {
  const reader = createCodexReader(opts);
  const steps = readAll(reader, codexLines);

  it('turns the rollout into short steps, in order', () => {
    expect(brief(steps)).toEqual([
      `prompt: Make the board columns wrap. DB url postgres://me:${MASK}@db/x`,
      'command: rg -n "columns" src/world/board',
      'result: Done (ok)',
      'edit: src/world/board/paintWhiteboard.ts',
      'edit: src/world/board/wrap.ts',
      'command: npm run typecheck',
      'result: Failed (exit 2) (failed)',
      'plan: Updated plan (1/3 done)',
      'reply: Columns now wrap. Typecheck needs one more fix.',
      'note: Interrupted by user',
    ]);
  });

  it('reads the session header, repo included', () => {
    expect(reader.meta()).toEqual({
      id: '0199aaaa-bbbb-7ccc-8ddd-eeeeffff0000',
      cli: 'codex',
      cwd: '~/code/forgeville',
      branch: 'board-fix',
      model: 'gpt-5.2-codex',
      repo: 'ragzest/ForgeVille',
      cliVersion: '0.80.0',
    });
  });

  it('never lets instructions, reasoning, diffs or output through', () => {
    const all = JSON.stringify(steps);
    for (const s of ['SYSTEM TEXT', 'PRIVATE', 'environment_context', 'OLD', 'NEW FILE', 'SECRET', 'pa55']) {
      expect(all).not.toContain(s);
    }
  });
});

describe('repoFromRemote', () => {
  it.each([
    ['git@github.com:ragzest/ForgeVille.git', 'ragzest/ForgeVille'],
    ['https://github.com/ragzest/ForgeVille', 'ragzest/ForgeVille'],
    ['https://github.com/ragzest/ForgeVille.git/', 'ragzest/ForgeVille'],
    ['https://gitlab.com/a/b.git', null],
    [null, null],
  ])('%s → %s', (url, repo) => {
    expect(repoFromRemote(url)).toBe(repo);
  });
});
