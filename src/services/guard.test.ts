import { describe, expect, it } from 'vitest';
import { findExternalEffects } from './guard.ts';

// Raw source of everything the workflow runs on, minus tests, this guard's own pattern list, and the
// read-only GitHub reader (PG-02), which the user asked for and which is checked on its own below.
const sources = import.meta.glob<string>(
  [
    '/src/domain/**/*.ts',
    '/src/services/**/*.ts',
    '/src/store/**/*.ts',
    '/src/office/**/*.ts',
    '/src/live/**/*.ts',
    '/src/agents/**/*.ts',
    '!**/*.test.ts',
    '!/src/services/guard.ts',
    '!/src/services/github/client.ts',
    '!/src/services/live/client.ts',
    '!/src/services/agents/client.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);
const agentsHelper = import.meta.glob<string>('/scripts/agents/*.ts', { query: '?raw', import: 'default', eager: true });
const bridge = import.meta.glob<string>('/scripts/bridge/*.ts', { query: '?raw', import: 'default', eager: true });
const agentsClient = import.meta.glob<string>('/src/services/agents/client.ts', { query: '?raw', import: 'default', eager: true });
const liveReader = import.meta.glob<string>('/src/services/live/client.ts', { query: '?raw', import: 'default', eager: true });
const githubReader = import.meta.glob<string>('/src/services/github/client.ts', { query: '?raw', import: 'default', eager: true });

describe('external-effect guard', () => {
  it('scans the mock service, domain, and store sources', () => {
    const files = Object.keys(sources);
    expect(files).toContain('/src/services/mock/service.ts');
    expect(files).toContain('/src/services/mock/scenarios.ts');
    expect(files).toContain('/src/store/workflowStore.ts');
    expect(files).toContain('/src/domain/policy.ts');
    expect(files).toContain('/src/live/claudeCode.ts');
    expect(files).toContain('/src/agents/machine.ts');
  });

  it.each(Object.entries(sources))('%s has no process, network, GitHub, or agent SDK access', (_file, source) => {
    expect(findExternalEffects(source)).toEqual([]);
  });

  it('the GitHub reader only reads: GET requests to api.github.com, no SDKs or processes', () => {
    const source = Object.values(githubReader)[0] ?? '';
    expect(source).not.toBe('');
    expect(findExternalEffects(source).sort()).toEqual(['GitHub API URL', 'fetch call']);
    expect(source).not.toMatch(/method\s*:/);
    expect(source).not.toMatch(/\b(POST|PUT|PATCH|DELETE)\b/);
    expect(source.match(/https?:\/\/[\w.-]+/g)?.every((u) => u === 'https://api.github.com' || u === 'https://github.com')).toBe(true);
  });

  it('the local sessions reader (LS-03) only GETs 127.0.0.1', () => {
    const source = Object.values(liveReader)[0] ?? '';
    expect(source).not.toBe('');
    expect(findExternalEffects(source)).toEqual(['fetch call']);
    expect(source).not.toMatch(/method\s*:/);
    expect(source).not.toMatch(/\bbody\s*:/);
    expect(source.match(/https?:\/\/[\w.-]+/g)).toEqual(['http://127.0.0.1']);
  });

  it('the agents client (RA-03) only talks to 127.0.0.1, with a fixed list of commands', () => {
    const source = Object.values(agentsClient)[0] ?? '';
    expect(source).not.toBe('');
    expect(findExternalEffects(source)).toEqual(['fetch call']);
    expect(source.match(/https?:\/\/[\w.-]+/g)).toEqual(['http://127.0.0.1']);
    expect(source).toMatch(/if \(!AGENT_COMMANDS\.includes\(command\)\)/);
    expect(source).not.toMatch(/\b(PUT|PATCH|DELETE)\b/);
  });

  it('the local sessions helper (LS-02) only serves 127.0.0.1: no processes, no outbound calls, no SDKs', () => {
    const source = Object.values(bridge).join('\n');
    expect(source).not.toBe('');
    expect(findExternalEffects(source)).toEqual(['node net/http import']);
    expect(source).toMatch(/\.listen\(PORT, '127\.0\.0\.1'/);
    expect(source).not.toMatch(/\b(request|get)\s*\(\s*['"`]https?:/);
    expect(source).not.toMatch(/writeFileSync\((?!CONFIG_FILE)/);
  });

  it('the agent runner (RA-02, RA-04) starts processes only as argument lists, serves only 127.0.0.1, pushes only agent branches', () => {
    const source = Object.values(agentsHelper).join('\n');
    expect(source).not.toBe('');
    expect(findExternalEffects(source).sort()).toEqual(['child_process import', 'node net/http import']);
    expect(source).toMatch(/\.listen\(PORT, '127\.0\.0\.1'/);
    // Only spawn with an argument array: no shell, no exec of a command string.
    expect(source).not.toMatch(/\bshell\s*:/);
    expect(source).not.toMatch(/\b(exec|execSync|execFileSync|spawnSync)\s*\(/);
    expect(source).not.toMatch(/\b(request|get)\s*\(\s*['"`]https?:/);
    // RA-04: pushes only agent/* branches, with a lease, never a plain force push or a push to another ref.
    expect(source.match(/'push',[^\]]*\]/g)).toEqual(["'push', '--force-with-lease', 'origin', `HEAD:refs/heads/${task.branch}`]"]);
    expect(source).toMatch(/if \(!task\.branch\.startsWith\('agent\/'\)\) throw/);
    // Merges only at the reviewed head commit, by squash.
    expect(source).toMatch(/'merge_method=squash', '-f', `sha=\$\{sha\}`/);
    // The agent's environment never carries a GitHub token.
    expect(source).toMatch(/'GH_TOKEN', 'GITHUB_TOKEN'/);
  });

  it('scenario construction does not use Math.random', () => {
    for (const [file, source] of Object.entries(sources)) {
      expect(source.includes('Math.random'), file).toBe(false);
    }
  });

  it('catches the things it forbids', () => {
    expect(findExternalEffects("import { spawn } from 'node:child_process';")).toEqual(['child_process import']);
    expect(findExternalEffects("const cp = require('child_process');")).toEqual(['child_process import']);
    expect(findExternalEffects("import { Octokit } from '@octokit/rest';")).toEqual(['GitHub client import']);
    expect(findExternalEffects("await fetch('https://api.github.com/repos')")).toEqual(['fetch call', 'GitHub API URL']);
    expect(findExternalEffects('const ws = new WebSocket(url);')).toEqual(['WebSocket']);
    expect(findExternalEffects("import Anthropic from '@anthropic-ai/sdk';")).toEqual(['agent SDK import']);
    expect(findExternalEffects('const x = prefetchList();')).toEqual([]);
  });
});
