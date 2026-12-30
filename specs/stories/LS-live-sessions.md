# LS — Real coding sessions on desk screens

Status: in progress
Milestone: 0.9 (live sessions)
Plan the owner approved: https://claude.ai/artifact/3fzxQAo5TYL5NJwcN7q7UE

This is the follow-up spec that [E11](../epics/E11-future-boundary.md) asks for before any real session data reaches the office. It does **not** start E11: nothing here runs, steers, or talks to an agent.

## Story

As the owner, I want the desk monitors to show the Claude Code and Codex sessions I really have open on my computer, so the office shows my real work as it happens. I want my code and secrets to stay on my machine.

## The runtime boundary

- **Runtimes:** Claude Code and the Codex CLI, as already installed and used by the owner. ForgeVille does not start, install, or configure them.
- **What is read:** only the session files those CLIs already write: `~/.claude/projects/**/*.jsonl` (Claude Code) and `~/.codex/sessions/**/rollout-*.jsonl` (Codex). Read-only. Nothing in them is changed, moved, or deleted.
- **Who reads them:** a small helper, `forgeville-bridge` (`scripts/bridge/`), started by the owner on their own computer. It spawns no shells, imports no agent SDK, and makes no outbound network calls.
- **Permission boundary:** the office only watches. Pause, interrupt, request changes and merge stay simulated-only and are hidden on live desks. No keystroke, prompt, or file ever goes from the office to a session.
- **Network boundary:** the helper listens on `127.0.0.1` only, and every request must carry the pairing code it prints at start. In the app, `src/services/live/client.ts` is the only code allowed to reach `127.0.0.1`, and only with GET. The guard test enforces both.
- **Simulated labels** are removed only on desks fed by a live session. Demo mode stays fully simulated and is never mixed with live sessions.

## What leaves the session file

The helper turns each new line into a short **step** before anything leaves it (`src/live/`, pure code shared with the app for tests):

| Kind | Example on the screen | Source |
| --- | --- | --- |
| `prompt` | `> fix the flaky lift test` | the owner's message, first 240 characters |
| `reply` | `● The test waits for…` | Claude's or Codex's written reply, code blocks replaced by `[code]`, 600 characters |
| `read` | `Read(src/world/lift.ts)` | file read |
| `edit` | `Update(src/world/lift.ts)` | file edited or written (path only) |
| `search` | `Search("liftDoor")` | grep, glob, web search |
| `command` | `Bash(npm test)` | shell command, first line, 160 characters |
| `result` | `⎿ Failed (exit 1)` | pass or fail of a command or edit; never its output |
| `tool` | `● Task: review the diff` | any other tool, by name and a short label |
| `plan` | `● Updated todos (3/5 done)` | todo or plan updates, counts only |
| `note` | `Interrupted by user` | interruptions, errors from the API |

Dropped in the helper and never sent: file contents, diffs, command output, tool results, thinking, sub-agent transcripts, system and instruction messages, images.

Owner decision (2026-12-30): **actions and replies** are shown. Replies and prompts are still cleaned:

- secret-looking text is masked as `•••`: private keys, API keys and tokens of the common providers (Anthropic, OpenAI, GitHub, Slack, AWS, Google, Stripe, npm), JWTs, `Bearer` tokens, passwords in URLs, `NAME=value` where the name says key, token, secret, password or credential, e-mail addresses, and long random-looking strings;
- the home folder becomes `~`, and paths inside the session's folder become relative;
- terminal escape codes and control characters are removed.

Nothing is stored: the app keeps the last 40 steps per session in memory. The pairing code is the only thing saved, in this browser's local storage.

## Slices

| Id | Title | Status |
| --- | --- | --- |
| LS-01 | This spec, the step format, Claude Code and Codex line readers, secret masking | done |
| LS-02 | The helper: find and follow session files, git repo and branch, local feed with pairing code | done |
| LS-03 | Sessions at desks: pairing in the Projects panel, live desks on the matching project floor, real header and rows | done |
| LS-04 | People at session desks: typing, your turn, resting; session count in mission control | done |

## Verification

- LS-01: `src/live/*.test.ts` on made-up session lines only. No real session file is ever committed.
- LS-02: `src/live/store.test.ts` (following files, quiet sessions, who may read the feed), and a guard test that the helper imports only `node:http` for networking, listens on 127.0.0.1 and writes only its pairing code file. Manual check: a fake home built from the fixtures, `HOME=<fake> npm run bridge`, then `curl` with and without the code, from a foreign origin, and a preflight.

## The helper (LS-02)

- `scripts/bridge/bridge.ts`, run with `npm run bridge` (Node 22.6+ type stripping, no new dependencies). Logic lives in `src/live/store.ts` so it is unit tested.
- Rescans every 1.5 s; reads only bytes added since last time, keeping a half-written last line for the next pass. A file that shrinks is read again from the start.
- Claude Code files don't record the remote, so the helper reads the nearest `.git/config` above the session folder (worktrees through `commondir`) for `owner/name`. Codex records it.
- `GET /v1/sessions` with `Authorization: Bearer <code>` returns `{ version: 1, generatedAt, sessions: [{ meta, steps, lastActivityAt }] }`. Host must be `127.0.0.1` or `localhost` on the port (stops DNS rebinding); Origin must be ForgeVille's dev or preview server or one passed with `--origin`. Preflights answer `Access-Control-Allow-Private-Network: true` so Chrome lets a hosted page ask.
- Pairing code: 12 random characters in `~/.forgeville/bridge.json` (mode 600), kept across restarts; `--new-code` replaces it.
- Screenshots use a fake feed, never the owner's sessions.

## Sessions at desks (LS-03)

- Pairing: Projects panel → **Your coding sessions**: pairing code and port. Saved as `forgeville.bridge.v1` in this browser. `src/office/liveSessions.ts` polls every 2 s (10 s while the helper is down, paused while the tab is hidden) through `src/services/live/client.ts`, the only code allowed to reach 127.0.0.1. `src/live/feed.ts` checks the feed and masks it again.
- Placement: a session joins the floor of the project whose repo it works in (`owner/name`, any case). Live mode only: the demo never shows real sessions. A session in a repo with no project is listed in the panel with **Create project**; one outside any GitHub repo is listed but has no floor (this replaces the "Other work" area of the plan, so no floor is invented).
- Desk: `desk:cli:<session id>`, occupant `local-session`, source `local`, listed before GitHub people. Name `Claude Code · <branch>`. When GitHub has an open pull request from the session's branch, the tablet shows it and its card.
- State, on the helper's clock: **working** (a line in the last 20 s), **your turn** (quiet, last step a reply), **quiet** (otherwise, or after 15 min).
- Monitor: the CLI's own header (model, folder, branch), one row per step (`liveCliRows`), failed results in red, spinner while working, a WAITING FOR YOU strip on your turn, a green **LIVE** tag instead of SIMULATED, footer `live · read-only`.
- Desk panel: the tablet, the branch's pull request, and the latest steps.
- Verification: `src/live/feed.test.ts`, `src/office/liveSessions.test.ts`, `src/world/screens/liveCli.test.ts`, the LS-03 cases in `officeState.test.ts`, the guard test, and `e2e/live-floors.spec.ts` (fake helper through `page.route`). Pictures in `docs/screenshots/LS-03/`, from the real helper run on a made-up home folder.

## Life at the desk (LS-04)

- `sessionCharacters` (`src/world/characters/models.ts`) seats one person at each real session's desk on a live floor: typing while it writes, leaning back with an amber hourglass and **Your turn** when it has replied, resting when quiet. No errands, meetings or confetti: nothing in a session says where anyone walks. GitHub people's desks stay empty, as before. Reduced motion keeps them still.
- Mission control: `PortfolioRow.sessions` and totals; the video wall's source line reads `Live from GitHub · 2 coding sessions, 1 working`, and the Projects panel's portfolio lists them per floor.
- The desk panel's step list opens on the newest step and follows new ones.
- Verification: `src/world/characters/sessionCharacters.test.ts`, `missionControl.test.ts`. Pictures in `docs/screenshots/LS-04/`.
