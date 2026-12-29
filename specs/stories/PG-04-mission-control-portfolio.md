# PG-04 — Mission control shows every project

Status: done
Epic: Projects and GitHub (milestone 0.7)
Depends on: PG-03

## Story

As the owner, I want mission control to show every project at a glance, from real data, so the ground floor is where I run the company.

## What landed

- `src/office/portfolio.ts`: `portfolio(officeState)` gives one row per project (floor, repo, sync, counts per column including hidden Done, open PRs, and what needs attention: a failed sync or blocked work) plus totals. Counted from `OfficeState` only, so it always agrees with each floor's board. The ground-floor 3D screens can use the same function.
- Mission control opens with **Your projects · live from GitHub** once the user has projects. Projects without a repo show dashes, not zeros.
- The header says **Live** with the project count, and that the 3D floors still show the simulated demo, instead of **Simulated**.

## Verification

- `portfolio.test.ts`, and a UI test in `ProjectsPanel.ui.test.tsx`.
- Before and after screenshots in `docs/screenshots/PG-04/`.
