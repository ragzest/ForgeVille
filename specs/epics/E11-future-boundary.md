# E11 — Future boundary: one real runtime

Status: lifted for hired agents (see [RA stories](../stories/RA-real-agents.md))

This epic is a boundary, not a backlog item. Do not implement it during milestone 0.

## Intent

After the simulated office is solid, connect one coding-agent runtime to an isolated local workspace. The office should keep using `WorkflowPort`. A new adapter would translate real session events into the same snapshot shape.

## Not allowed yet

- Importing Claude Code, Codex, Pi, or OpenCode SDKs
- Spawning shells
- Reading or writing GitHub
- Sending repository files to a hosted model
- Treating mock merge policy as permission to merge a real branch

## Entry criteria

- Every milestone-0 story is done.
- The effect-guard test still fails the build if production UI imports a real adapter by accident.
- A follow-up spec names the runtime, the isolated directory, the permission boundary, and how simulated labels are removed only for that live session.

Until those exist, contributors stop at E09.

## Lifted (2026-12-30)

The owner asked for agents that take a task to a merged pull request, and chose that agents merge on their own once tests, a second agent's review and GitHub's checks pass. [RA-real-agents](../stories/RA-real-agents.md) is the follow-up spec: it names the runtimes (Claude Code, Codex CLI), the isolated directory (a git worktree per task), the permission boundary (agents write only to their worktree; the `npm run agents` helper alone pushes and merges, through the merge gate) and how simulated labels come off (only on hired agents' desks). Everything above stays true for the app, the domain and the store: only the helper may start processes or write to GitHub.
