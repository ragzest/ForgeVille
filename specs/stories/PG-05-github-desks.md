# PG-05 — Desks and tablets for real people

Status: done
Epic: Projects and GitHub (milestone 0.7)
Depends on: PG-02

## Story

As the owner, I want a live project's floor to have people at desks, with tablets saying what each is really working on, without inventing agents.

## What landed

- No real agents exist yet, so on a live project `OfficeState` gives one desk to each person GitHub shows on open work (assignees, and authors of stand-alone PRs). Desk id `desk:gh:<login>`, `occupant: 'github-user'`; simulated desks say `occupant: 'agent'`.
- Their tablet comes only from their own open cards, most active first (In Progress, In Review, Blocked, Ready, Backlog): status, activity ("Working on draft PR #9", "Waiting on review of PR #38 (+3 more)", "Blocked on #3", "Assigned #5, not started"), task link, stage and PR. Someone whose work all closed shows Available, no assignment.
- The Projects panel's board lists these tablets under **At their desks**.

## Verification

- `officeState.test.ts` (`githubDesks`), UI test in `ProjectsPanel.ui.test.tsx`.
- Before and after in `docs/screenshots/PG-05/`.
