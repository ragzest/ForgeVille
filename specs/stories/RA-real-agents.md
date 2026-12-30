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
| RA-02 | Agent runner `npm run agents`: worktrees, Claude Code and Codex runs, tests, limits, stop | done |
| RA-03 | New task from a project board becomes a GitHub issue and joins the queue | done |
| RA-04 | Pull request, second agent's review, checks, merge | done |
| RA-05 | Hired agents at desks, from their real steps | done |
| RA-06 | CEO hiring desk, Stop all, usage in mission control | done |
| RA-07 | CEO hires on its own within the owner's headcount | done |

## Verification

- RA-01: `src/agents/*.test.ts` (every stage change, retries, hand-backs, self-review refused, out-of-order events refused, merge gate reasons, protected paths, picking, limits) and the guard test, which now scans `src/agents/`.
- RA-02: `src/agents/runner.test.ts` and `commands.test.ts` (the runner with fake effects: limits, stop, stop all, time-out, restart, hand-backs, API validation, exact CLI arguments, output parsing), the guard test for `scripts/agents/`, and `npm run agents:selftest` in CI.
- From RA-02: end-to-end runs against a local test repo with stand-in `claude`, `codex` and `gh` programs that make a known change. No real account is used in CI or in the cloud. The owner's first real run is on a small test repo.

## The agent runner (RA-02)

- `scripts/agents/agents.ts`, run with `npm run agents` (Node 22.6+, no new dependencies). The logic is in `src/agents/runner.ts`, which gets every effect (git, the CLIs, tests, saving) passed in, so it is unit tested and starts nothing itself.
- Files, all under `~/.forgeville/` (mode 600/700): `agents.json` (pairing code), `agents-state.json` (agents, tasks, projects, limits; no tokens, no code), `repos/<owner>/<name>` (one clone per repo, made with `gh repo clone`), `work/<owner>/<name>/<task id>` (worktrees), `logs/<task id>/` (full CLI, install and test output; stays on the computer).
- A run: fetch, fresh worktree on `agent/<task id>` from the default branch, install dependencies (`npm ci`, `pnpm`/`yarn --frozen-lockfile`, or `npm install --no-package-lock`), the developer's CLI with the prompt from `commands.ts`, the repo's test command (project setting, else detected from `package.json`, `Cargo.toml`, `go.mod`, `pyproject.toml`, `Makefile`), then a commit authored `<name> (ForgeVille agent)` with `Closes #<issue>`. `node_modules` never goes into the commit. The task then waits in `pushing` for RA-04, and its developer stays with it until it merges.
- Processes start with `spawn` and an argument list only, in their own process group; Stop, Stop all, the time limit and Ctrl+C kill the whole group. The agent's environment has `GH_TOKEN`/`GITHUB_TOKEN` removed.
- Tasks that were running when the runner quit are handed back on start (`needs you`), never resumed blindly.
- Local API on `127.0.0.1:4318` (`src/agents/api.ts`): `GET /v1/agents` (snapshot with usage); `POST /v1/projects`, `/v1/hire`, `/v1/fire`, `/v1/tasks`, `/v1/limits`, `/v1/stop`, `/v1/stop-all`, `/v1/requeue`. Host, origin and pairing code as for the bridge, and POSTs must be JSON (a page elsewhere can't send them without a preflight). Bodies are capped at 64 KB and validated; repo names, agent names and models are checked before use.

## Tasks from the office (RA-03)

- Pairing: Projects panel → **Agents you hire**: pairing code and port (4318). Saved as `forgeville.agents.v1` in this browser. `src/office/agentsRunner.ts` polls `GET /v1/agents` every 3 s (10 s while the runner is down, paused while the tab is hidden) through `src/services/agents/client.ts`, the only code allowed to talk to the runner: 127.0.0.1 only, a fixed list of command paths, GET and POST only. `src/agents/feed.ts` checks the snapshot with the runner's own state reader.
- Per project, **Agents may work on <project>** switches `POST /v1/projects`. Off until switched on.
- Board panel on a live project: **Tasks for agents**, with **New task** (title, optional details) and the project's latest agent tasks: stage in plain words, the developer, why it was handed back, **Stop** while running and **Try again** once stopped or handed back. It says what is missing first: the runner, the project switch, a developer, a reviewer.
- The runner opens each task as a GitHub issue with the owner's `gh` login (`gh api repos/<repo>/issues -X POST`, label `forgeville`) as soon as it is created, so the board shows it as a card after the next GitHub sync (asked for 4 s after creating). A run waits for that issue; if `gh` cannot open it, the task is handed back and no agent starts. The issue number goes into the commit as `Closes #n`.
- Pictures in `docs/screenshots/RA-03/` use a made-up runner snapshot; no agent ran.

## Pull request, review and merge (RA-04)

- After the commit, the runner pushes `HEAD` to `refs/heads/agent/<task id>` only, with `--force-with-lease` (a retried task starts its branch again; a branch someone else pushed to is never overwritten), using `gh auth git-credential` for git.
- It opens the pull request with the owner's `gh` login against the default branch (or reuses the open one for the branch): the developer's summary, `Closes #n`, and a line saying an agent made it.
- The reviewer is a reviewer on the floor, the other tool where possible, never the author. It runs in the same worktree read-only (Claude Code without edit tools; Codex `--sandbox read-only`), looks at `git diff origin/HEAD...HEAD`, and ends with `VERDICT: APPROVE` or `VERDICT: CHANGES`; anything unclear counts as changes. Its review goes on the pull request as a comment review naming the reviewer agent (GitHub doesn't let the pull request's own author approve). Changes send its notes to the developer's next run.
- Checks: the runner polls the head commit's check runs and statuses every 20 s, up to 45 minutes. A repo with no checks gets 60 s to start one, then counts as having none. Waiting for checks doesn't count against the run's time limit. A failure sends the task back to the developer once.
- Merge: the merge gate (`mergeBlockers`) with what GitHub says (mergeable, base and default branch, every changed path across pages, the head commit) plus: the head is the commit the runner pushed and the reviewer approved. Then a squash merge pinned to that commit (`sha=`), the agent branch deleted, the worktree removed. Anything off hands the task back with the reasons, e.g. `Not merged: Pull request has conflicts`.
- On restart, every task that was running is handed back.

## Hiring desk (RA-06)

Built before RA-05, because without it nobody can be hired from the office.

- **Hiring** in the header (and **Hiring desk** in mission control) opens the desk (`src/features/agents/HiringPanel.tsx`).
- Top: agents working of the limit, tasks started today of the limit, Claude Code's own cost estimate for today, and the red **Stop all agents** switch (`/v1/stop-all`); while on, it says so and offers **Let agents work again**.
- One section per project floor (`floorTeams`, counted from the runner's snapshot only): each hire's name, role, tool, model, who hired them, what they're doing now (`Coding #97 · …`, `Reviewing …`, `Free`) and **Let go** (`/v1/fire`, stops their running task first). Open positions show while a floor has no developer or no reviewer, plus how many tasks wait.
- **Hire an agent**: floor, role, tool, name (the first free one of a fixed list is suggested), optional model. Says each hire uses the owner's own account.
- **Limits**: agents at once, tasks per day, minutes per run, review rounds, within the ranges in `limits.ts`.
- Mission control shows one line from the runner: hired, working, merged, needing you, and whether all are stopped.
- Pictures in `docs/screenshots/RA-06/` use a made-up runner snapshot.

## RA-05: Hired agents at desks

- Every agent hired onto a project floor gets a desk (`desk:agent:<id>`, occupant `hired-agent`), ahead of real sessions and GitHub people. Only in live mode.
- The tablet shows name, role and tool, and the runner's stage in words. It also shows the GitHub issue and pull request the task points at. A free agent reads "Available". A task handed back reads "Needs you" with the reason. A reviewer shows "Reviewing" while a task is in review.
- If the live sessions helper also follows the agent's CLI session (same repo, tool and `agent/<task>` branch), that session's real steps fill the monitor. The session then gets no second desk.
- Characters sit at every hired agent's desk, typing while coding or reviewing.

## RA-07: The CEO hires on its own

- The owner sets "Agents the CEO may hire on its own" on the hiring desk (default 0, so nothing happens until they raise it, max 12). Only the CEO's own hires count against it.
- On each runner tick, for every floor open to agents whose oldest queued task has waited 10 minutes:
  - no reviewer on the floor: hire a reviewer on the other tool than most developers use;
  - otherwise, more queued tasks than free developers: hire a developer on the tool most developers use (Claude Code when tied).
- One hire per floor at a time, then a 10 minute pause on that floor. Nothing is hired while Stop all is on. The CEO never lets anyone go.
- Hires carry `hiredBy: 'ceo'`, show "hired by the CEO" on the desk, and are logged by the runner. Code: `src/agents/ceo.ts`, called from the runner's tick.
