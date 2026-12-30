# RA — Real agents that finish real tasks

Status: in progress
Milestone: 1 (real agents)
Plan the owner approved (2026-12-30): https://claude.ai/artifact/GRRH2Dg2PV2FV4d5NXeJP1

This is the follow-up spec [E11](../epics/E11-future-boundary.md) asks for before ForgeVille runs a real agent. It names the runtime, the isolated directory, the permission boundary, and how simulated labels come off. The owner chose that agents merge on their own once tests, a second agent's review and GitHub's checks pass.

## Story

As the owner, I want to create a task in the office and have an agent I hired pick it up, code it, test it, open a pull request, get it reviewed by another agent and merge it, so the office does real work. As the CEO, I want to hire agents into positions on each project floor.

## The runtime boundary

- **Runtimes:** Claude Code (`claude -p`, stream-json output) and the Codex CLI (`codex exec --json`), as installed and signed in on the owner's computer. Each hire uses the owner's own account. ForgeVille installs and configures neither.
- **Who runs them:** a helper the owner starts, `npm run agents` (`scripts/agents/`, RA-02). It is the only ForgeVille code that may start processes or write to GitHub. The read-only `npm run bridge` stays read-only. The app, the domain, the store and `src/agents/` never start a process or call GitHub; the guard test enforces it.
- **Isolated directory:** each task runs in its own git worktree, `~/.forgeville/work/<owner>/<name>/<task id>`, on branch `agent/<task id>`. The agent's CLI is started with that folder as its working directory and may write only there.
  - Claude Code: a fixed tool allow-list (read, edit and write files; the repo's install, test, lint and build commands; read-only git), no web tools, `--max-turns` from the limits.
  - Codex: `--sandbox workspace-write`, network off.
- **Permission boundary:**
  - Agents only change files in their worktree. They never push, merge, call `gh`, or use the owner's GitHub token.
  - The helper does every GitHub write with the owner's `gh` login: opens the task's issue (label `forgeville`), pushes `agent/*` branches, opens the pull request, posts the reviewer agent's review, and squash-merges. Never a force push, never a push to the default branch, never a change to branch protection.
  - Agents work only on projects where the owner switched on **Agents may work here**.
  - A pull request that touches `.github/workflows/`, `.github/actions/`, `CODEOWNERS`, `.forgeville/` or `.git` is never merged.
- **Merge gate** (`src/agents/merge.ts`): the task is in `merging`; the repo's tests passed in the worktree; a reviewer agent other than the author approved the latest commit; GitHub's checks passed (or the repo has none); the pull request merges cleanly into the default branch; it changes something and touches no protected path. Nothing in a task, comment or agent reply can skip a step.
- **Network boundary:** the helper listens on `127.0.0.1` only, with a pairing code, like the bridge. Only the app's agents client may send it commands (RA-03).
- **Stopping:** Stop on a desk, Stop all in the CEO office, or quitting the helper ends the CLI's whole process group. A stopped task keeps its branch and goes back to the owner.
- **Simulated labels:** desks of hired agents show a green **AGENT** tag, the real branch and pull request. Demo mode stays fully simulated and never mixes with real agents.

## The task's life

`src/agents/machine.ts` decides every stage change; the runner only reports what happened.

| Stage | Waits for | Then |
| --- | --- | --- |
| queued | a free developer on the floor, a reviewer on the floor, a free slot | setup |
| setup | worktree ready | coding |
| coding | the CLI run ends | testing |
| testing | the repo's test command | pushing; on failure coding again once, then **needs you** |
| pushing | branch pushed, pull request open | reviewing |
| reviewing | the reviewer agent's verdict | checks; changes requested sends it back to coding, the second request hands it back |
| checks | GitHub's checks on the head commit | merging; a failure sends it back to coding once |
| merging | the merge gate, then the merge | merged |

Any running stage ends in **needs you** after the time limit or an error, and in **stopped** on Stop. The owner can put either back in the queue.

## Limits

`src/agents/limits.ts`. Defaults, all changeable in the office within a range:

| Limit | Default | Range |
| --- | --- | --- |
| Agents working at once | 2 | 1–6 |
| Tasks started per day | 10 | 1–100 |
| Minutes per run | 30 | 5–120 |
| Claude Code turns per run | 60 | 5–200 |
| Test retries | 1 | 0–3 |
| Review rounds | 2 | 1–5 |
| Check retries | 1 | 0–3 |
| Headcount the CEO hires on its own | 0 | 0–12 |

## Hiring

Roles: **developer** and **reviewer**. A hire names the role, tool, model, name and project floor. A floor needs a reviewer before its tasks start. The reviewer is a reviewer on the same floor, preferring the other tool from the author's, never the author (`src/agents/pick.ts`).

## Slices

| Id | Title | Status |
| --- | --- | --- |
| RA-01 | This spec; task, agent and limit model; task machine; merge gate; work picking; guard covers `src/agents/` | done |
| RA-02 | Agent runner `npm run agents`: worktrees, Claude Code and Codex runs, tests, limits, stop | not started |
| RA-03 | New task from a project board becomes a GitHub issue and joins the queue | not started |
| RA-04 | Pull request, second agent's review, checks, merge | not started |
| RA-05 | Hired agents at desks, from their real steps | not started |
| RA-06 | CEO hiring desk, Stop all, usage in mission control | not started |
| RA-07 | CEO hires on its own within the owner's headcount | not started |

## Verification

- RA-01: `src/agents/*.test.ts` (every stage change, retries, hand-backs, self-review refused, out-of-order events refused, merge gate reasons, protected paths, picking, limits) and the guard test, which now scans `src/agents/`.
- From RA-02: end-to-end runs against a local test repo with stand-in `claude`, `codex` and `gh` programs that make a known change. No real account is used in CI or in the cloud. The owner's first real run is on a small test repo.
