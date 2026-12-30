import type { AgentLimits, AgentTask, HiredAgent } from './types.ts';

/**
 * The exact command lines the agent runner starts. Pure, so the permission
 * boundary in the RA spec is visible and tested here: argument arrays only
 * (never a shell string), the worktree as the only place to write, no web,
 * no push.
 */

/** Claude Code tools an agent may use without asking. Everything else is refused in headless mode. */
export const CLAUDE_ALLOWED_TOOLS: readonly string[] = [
  'Read',
  'Edit',
  'MultiEdit',
  'Write',
  'Glob',
  'Grep',
  'LS',
  'TodoWrite',
  'Bash(npm test:*)',
  'Bash(npm run test:*)',
  'Bash(npm run lint:*)',
  'Bash(npm run build:*)',
  'Bash(npm run typecheck:*)',
  'Bash(npm ci:*)',
  'Bash(npm install:*)',
  'Bash(pnpm test:*)',
  'Bash(pnpm install:*)',
  'Bash(yarn test:*)',
  'Bash(yarn install:*)',
  'Bash(cargo test:*)',
  'Bash(cargo build:*)',
  'Bash(go test:*)',
  'Bash(go build:*)',
  'Bash(python -m pytest:*)',
  'Bash(pytest:*)',
  'Bash(make test:*)',
  'Bash(git status:*)',
  'Bash(git diff:*)',
  'Bash(git log:*)',
  'Bash(git show:*)',
  'Bash(ls:*)',
];

/** Refused even if a later allow-list grows: web, pushing, GitHub, and anything that leaves the worktree. */
export const CLAUDE_DENIED_TOOLS: readonly string[] = [
  'WebFetch',
  'WebSearch',
  'Bash(git push:*)',
  'Bash(git remote:*)',
  'Bash(git config:*)',
  'Bash(gh:*)',
  'Bash(curl:*)',
  'Bash(wget:*)',
  'Bash(sudo:*)',
  'Bash(ssh:*)',
];

export interface CliCommand {
  readonly program: 'claude' | 'codex';
  readonly args: readonly string[];
}

export function developerPrompt(agent: HiredAgent, task: AgentTask): string {
  const lines = [
    `You are ${agent.name}, a developer agent working on the GitHub repository ${task.repo}.`,
    `Your task${task.issue ? ` (issue #${String(task.issue)})` : ''}: ${task.title}`,
    '',
    task.body.trim() || '(No further description.)',
    '',
    'Rules:',
    '- Work only inside the current folder. It is a git worktree on its own branch.',
    '- Make the smallest change that completes the task. Add or update tests for it.',
    "- Run the project's tests before you finish, and fix what fails.",
    '- Do not commit, push, create branches, or change files under .github/workflows or CODEOWNERS. ForgeVille commits and pushes your work.',
    '- Do not print secrets or tokens.',
    '- Finish with a short summary of what you changed and why, in plain words.',
  ];
  if (task.feedback) lines.push('', 'Feedback on your previous attempt, address all of it:', task.feedback);
  return lines.join('\n');
}

export function reviewerPrompt(agent: HiredAgent, task: AgentTask): string {
  return [
    `You are ${agent.name}, a reviewer agent for the GitHub repository ${task.repo}.`,
    `Review the change on this branch against the default branch for the task: ${task.title}`,
    '',
    task.body.trim() || '(No further description.)',
    '',
    'Look at `git diff origin/HEAD...HEAD`. Check that it does what the task asks, has tests, and breaks nothing obvious.',
    'Do not edit any file.',
    'End your reply with exactly one line: `VERDICT: APPROVE` or `VERDICT: CHANGES`, after a short list of what must change (if anything).',
  ].join('\n');
}

export function cliCommand(agent: HiredAgent, prompt: string, limits: AgentLimits, readOnly = false): CliCommand {
  if (agent.tool === 'claude') {
    const allowed = readOnly ? CLAUDE_ALLOWED_TOOLS.filter((t) => !['Edit', 'MultiEdit', 'Write'].includes(t)) : CLAUDE_ALLOWED_TOOLS;
    return {
      program: 'claude',
      args: [
        '-p',
        prompt,
        '--output-format',
        'stream-json',
        '--verbose',
        '--max-turns',
        String(limits.claudeTurns),
        '--permission-mode',
        readOnly ? 'default' : 'acceptEdits',
        '--allowedTools',
        allowed.join(','),
        '--disallowedTools',
        [...CLAUDE_DENIED_TOOLS, ...(readOnly ? ['Edit', 'MultiEdit', 'Write'] : [])].join(','),
        ...(agent.model ? ['--model', agent.model] : []),
      ],
    };
  }
  return {
    program: 'codex',
    args: ['exec', '--json', '--sandbox', readOnly ? 'read-only' : 'workspace-write', ...(agent.model ? ['--model', agent.model] : []), prompt],
  };
}

/** The repo's test command, from the files at its root. Null when none is found. */
export function detectTestCommand(files: Readonly<Record<string, string | undefined>>): readonly string[] | null {
  const pkg = files['package.json'];
  if (pkg !== undefined) {
    let test: unknown;
    try {
      test = (JSON.parse(pkg) as { scripts?: Record<string, unknown> }).scripts?.test;
    } catch {
      test = undefined;
    }
    if (typeof test === 'string' && test.trim() && !test.includes('no test specified')) {
      if (files['pnpm-lock.yaml'] !== undefined) return ['pnpm', 'test'];
      if (files['yarn.lock'] !== undefined) return ['yarn', 'test'];
      return ['npm', 'test'];
    }
  }
  if (files['Cargo.toml'] !== undefined) return ['cargo', 'test'];
  if (files['go.mod'] !== undefined) return ['go', 'test', './...'];
  if (files['pyproject.toml'] !== undefined || files['pytest.ini'] !== undefined) return ['python', '-m', 'pytest'];
  if (files.Makefile !== undefined && /^test:/m.test(files.Makefile)) return ['make', 'test'];
  return null;
}

/** How to install dependencies in a fresh worktree, or null when nothing is needed. */
export function detectInstallCommand(files: Readonly<Record<string, string | undefined>>): readonly string[] | null {
  if (files['package.json'] === undefined) return null;
  if (files['pnpm-lock.yaml'] !== undefined) return ['pnpm', 'install', '--frozen-lockfile'];
  if (files['yarn.lock'] !== undefined) return ['yarn', 'install', '--frozen-lockfile'];
  if (files['package-lock.json'] !== undefined) return ['npm', 'ci', '--no-audit', '--no-fund'];
  // No lockfile: install without writing one, so the agent's commit doesn't gain a lockfile it didn't make.
  return ['npm', 'install', '--no-package-lock', '--no-audit', '--no-fund'];
}

export const ROOT_FILES_FOR_DETECTION: readonly string[] = ['package.json', 'pnpm-lock.yaml', 'yarn.lock', 'package-lock.json', 'Cargo.toml', 'go.mod', 'pyproject.toml', 'pytest.ini', 'Makefile'];
