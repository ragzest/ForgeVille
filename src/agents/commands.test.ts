import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS } from './limits.ts';
import { newTask } from './machine.ts';
import { checkApiRequest } from './api.ts';
import { cliCommand, detectInstallCommand, detectTestCommand, developerPrompt } from './commands.ts';
import { claudeOutcome, codexOutcome, reviewVerdict } from './output.ts';
import { loadState } from './state.ts';
import type { HiredAgent } from './types.ts';

const ada: HiredAgent = { id: 'a1', name: 'Ada', role: 'developer', tool: 'claude', model: 'opus', repo: 'a/b', hiredAt: '', hiredBy: 'owner' };
const task = { ...newTask({ id: 't1', repo: 'a/b', title: 'Add footer', body: 'Use the brand colour', issue: 4, now: '' }), feedback: 'Also test it' };

describe('agent commands', () => {
  it('starts Claude Code headless, with an allow-list, no web, no push', () => {
    const cmd = cliCommand(ada, 'do it', DEFAULT_LIMITS);
    expect(cmd.program).toBe('claude');
    expect(cmd.args.slice(0, 2)).toEqual(['-p', 'do it']);
    const at = (flag: string) => cmd.args[cmd.args.indexOf(flag) + 1];
    expect(at('--output-format')).toBe('stream-json');
    expect(at('--max-turns')).toBe('60');
    expect(at('--permission-mode')).toBe('acceptEdits');
    expect(at('--model')).toBe('opus');
    expect(at('--allowedTools')).not.toMatch(/Web|git push|gh:|Bash\(\*\)|Bash,/);
    expect(at('--disallowedTools')).toMatch(/WebFetch.*Bash\(git push:\*\).*Bash\(gh:\*\)/);
    expect(cmd.args).not.toContain('--dangerously-skip-permissions');
  });

  it('starts Codex in its workspace sandbox, or read-only for reviews', () => {
    const codex = { ...ada, tool: 'codex' as const, model: null };
    expect(cliCommand(codex, 'p', DEFAULT_LIMITS).args).toEqual(['exec', '--json', '--sandbox', 'workspace-write', 'p']);
    expect(cliCommand(codex, 'p', DEFAULT_LIMITS, true).args).toContain('read-only');
    expect(cliCommand(ada, 'p', DEFAULT_LIMITS, true).args.join(' ')).not.toMatch(/acceptEdits/);
  });

  it('writes the developer prompt with the rules and feedback', () => {
    const p = developerPrompt(ada, task);
    expect(p).toContain('(issue #4): Add footer');
    expect(p).toContain('Do not commit, push');
    expect(p).toMatch(/Feedback on your previous attempt[\s\S]*Also test it$/);
  });

  it('finds test and install commands', () => {
    expect(detectTestCommand({ 'package.json': '{"scripts":{"test":"vitest run"}}', 'pnpm-lock.yaml': '' })).toEqual(['pnpm', 'test']);
    expect(detectTestCommand({ 'package.json': '{"scripts":{"test":"echo \\"Error: no test specified\\" && exit 1"}}' })).toBeNull();
    expect(detectTestCommand({ 'go.mod': '' })).toEqual(['go', 'test', './...']);
    expect(detectTestCommand({ Makefile: 'build:\n\ttrue\ntest:\n\ttrue' })).toEqual(['make', 'test']);
    expect(detectTestCommand({})).toBeNull();
    expect(detectInstallCommand({ 'package.json': '{}', 'package-lock.json': '{}' })).toEqual(['npm', 'ci', '--no-audit', '--no-fund']);
  });
});

describe('run output', () => {
  it('reads Claude Code stream-json results, masking secrets', () => {
    const out = ['{"type":"system","subtype":"init"}', '{"type":"result","subtype":"success","is_error":false,"result":"Done. Token sk-ant-abcdefghijklmnop in /home/me/x","total_cost_usd":0.31,"num_turns":7}'].join('\n');
    const r = claudeOutcome(out, 0, '/home/me');
    expect(r).toMatchObject({ ok: true, costUsd: 0.31, turns: 7 });
    expect(r.reply).toBe('Done. Token ••• in ~/x');
    expect(claudeOutcome('{"type":"result","subtype":"error_max_turns","is_error":true}', 1, '/h').ok).toBe(false);
    expect(claudeOutcome('garbage', 0, '/h').ok).toBe(false);
  });

  it('reads Codex json events', () => {
    const out = ['{"type":"thread.started"}', '{"type":"item.completed","item":{"type":"agent_message","text":"Fixed it."}}', '{"type":"turn.completed"}'].join('\n');
    expect(codexOutcome(out, 0, '/h')).toEqual({ ok: true, reply: 'Fixed it.', costUsd: null, turns: 1 });
    expect(codexOutcome(`${out}\n{"type":"turn.failed"}`, 0, '/h').ok).toBe(false);
  });

  it('reads review verdicts, treating anything unclear as changes', () => {
    expect(reviewVerdict('Looks good.\nVERDICT: APPROVE')).toEqual({ approve: true, notes: 'Looks good.' });
    expect(reviewVerdict('- add a test\n`VERDICT: CHANGES`')).toEqual({ approve: false, notes: '- add a test' });
    expect(reviewVerdict('I approve').approve).toBe(false);
  });
});

describe('local API checks', () => {
  const req = { method: 'POST', host: '127.0.0.1:4318', origin: 'http://localhost:5173', authorization: 'Bearer c0de', contentType: 'application/json' };
  const check = (patch: object) => checkApiRequest({ ...req, ...patch }, 4318, ['http://localhost:5173'], 'c0de');
  it('lets only the paired page in, with JSON', () => {
    expect(check({})).toBe('ok');
    expect(check({ host: 'evil.test:4318' })).toBe('bad-host');
    expect(check({ origin: 'https://evil.test' })).toBe('bad-origin');
    expect(check({ authorization: 'Bearer nope' })).toBe('bad-code');
    expect(check({ contentType: 'text/plain' })).toBe('bad-type');
    expect(check({ method: 'DELETE' })).toBe('bad-method');
    expect(check({ method: 'OPTIONS', authorization: undefined })).toBe('preflight');
  });
});

describe('saved state', () => {
  it('survives broken files and drops malformed entries', () => {
    expect(loadState('not json').agents).toEqual([]);
    const s = loadState(JSON.stringify({ version: 1, agents: [{ id: 'a', name: 'A', repo: 'x/y', role: 'boss', tool: 'claude' }], projects: [{ repo: 'X/Y', allowed: true, testCommand: ['npm', 'test'] }], limits: { concurrent: 3 }, stopAll: true }));
    expect(s.agents).toEqual([]);
    expect(s.projects).toEqual([{ repo: 'x/y', allowed: true, testCommand: ['npm', 'test'] }]);
    expect(s.limits.concurrent).toBe(3);
    expect(s.stopAll).toBe(true);
  });
});
