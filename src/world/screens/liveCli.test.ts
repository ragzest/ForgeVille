import { describe, expect, it } from 'vitest';
import { createClaudeCodeReader } from '../../live/claudeCode.ts';
import { createCodexReader } from '../../live/codex.ts';
import { claudeCodeLines } from '../../live/fixtures/claudeCode.ts';
import { codexLines } from '../../live/fixtures/codex.ts';
import { liveCliRows } from './cli.ts';

const opts = { home: '/Users/sam', fallbackId: 'f' };

describe('liveCliRows', () => {
  it('draws a Claude Code session as Claude Code does, one step per row', () => {
    const reader = createClaudeCodeReader(opts);
    const steps = claudeCodeLines.flatMap((l) => reader.push(l));
    const rows = liveCliRows('claude', steps);
    expect(rows.map((r) => `${r.glyph} ${r.text}`.trim())).toEqual([
      '> The lift test is flaky, fix it. My token is •••',
      "● I'll look at the lift test first.",
      '● Read(src/world/lift.test.ts)',
      '● Update(src/world/lift.ts)',
      '● Bash(npm test -- src/world/lift.test.ts)',
      '⎿ Failed (exit 1)',
      '● Bash(npm test -- src/world/lift.test.ts)',
      '⎿ Done',
      '● Update Todos',
      '● github · create_issue',
      '● Search(liftDoor)',
      '● Fixed it: [code] The test passes now.',
      '> /clear',
      'Interrupted by user',
    ]);
    expect(rows.find((r) => r.text === 'Failed (exit 1)')?.tone).toBe('err');
  });

  it('draws a Codex session as Codex does', () => {
    const reader = createCodexReader(opts);
    const rows = liveCliRows('codex', codexLines.flatMap((l) => reader.push(l)));
    expect(rows.slice(0, 5).map((r) => `${r.glyph} ${r.text}`.trim())).toEqual([
      '› Make the board columns wrap. DB url postgres://me:•••@db/x',
      '• Ran rg -n "columns" src/world/board',
      '└ Done',
      '• Edited src/world/board/paintWhiteboard.ts',
      '• Edited src/world/board/wrap.ts',
    ]);
  });

  it('wraps a long reply onto at most three rows', () => {
    const text = Array.from({ length: 60 }, (_, i) => `word${String(i)}`).join(' ');
    const rows = liveCliRows('claude', [{ at: '2026-12-30T05:00:00Z', kind: 'reply', text }]);
    expect(rows).toHaveLength(3);
    expect(rows[0]?.glyph).toBe('●');
    expect(rows.slice(1).every((r) => r.nested && r.glyph === '')).toBe(true);
    expect(rows[2]?.text.endsWith('…')).toBe(true);
  });
});
