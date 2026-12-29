# PG-03 — Create and manage projects in the app

Status: done
Epic: Projects and GitHub (milestone 0.7)
Depends on: PG-01, PG-02

## Story

As the owner, I want to create projects, connect a GitHub repository to each, and see their real issues and pull requests, without leaving the office.

## What landed

- A **Projects** button in the header opens the Projects panel (`src/features/projects/ProjectsPanel.tsx`).
- With no projects, the panel says the office is a simulated demo and offers the new-project form (name, GitHub repository as `owner/name` or a link, description).
- Each project shows its floor, repository link, sync state ("Synced 2 min ago · 3 open issues · 1 open PR", or the plain-language error), and Board, Refresh, Edit and Remove. Remove asks twice and says the floor becomes vacant; nothing on GitHub changes.
- Board lists cards by the six columns, each linking to GitHub, with priority, assignees and the linked PR.
- GitHub access: an optional token, saved in this browser only, with the requests left this hour.

The 3D floors, desk tablets and wall board move to `OfficeState` in the floors and Kanban threads; until then the 3D office still shows the simulated demo.

## Verification

- `ProjectsPanel.ui.test.tsx`: demo note, create with validation, live mode, cards by column with links, two-step remove, token save and remove.
- Screenshots in `docs/screenshots/PG-03/`, taken against ragzest/ForgeVille's real pull requests (served from a `gh api` capture, since this container's address had used GitHub's anonymous limit).
