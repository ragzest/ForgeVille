# PG-01 — Projects and the OfficeState interface

Status: done
Epic: Projects and GitHub (milestone 0.7)

## Story

As the owner, I want to create projects and give each one a GitHub repository and its own floor, so the office shows my real work. As a developer of the 3D office, I want one read-only interface for floors, boards, desks and tablets, so every view shows the same data.

## What landed

- `src/office/projects.ts`: `UserProject` (name, description, repo, floor), repo parsing (`owner/name`, github.com links, `git@` remotes), draft checks, floor numbering.
- `src/office/projectsStore.ts`: zustand store saved to this browser's local storage (`forgeville.projects.v1`). Create, update, connect or disconnect a repo, remove. Removing a project leaves its floor vacant; the next new project fills the lowest free floor.
- `src/office/repoData.ts`: the shape of synced GitHub issues and pull requests (`RepoSync`), filled by the GitHub sync in PG-02.
- `src/office/officeState.ts`: `OfficeState`, the interface the 3D office reads.

## OfficeState

- **Modes.** `demo` while the user has no projects: the built-in simulated scenario, every record marked `source: 'simulated'`. `live` once they have one: only their projects and only what GitHub returned. The two are never mixed.
- **Floors**, bottom to top: level 0 mission control, levels 1..N project floors (gaps are vacant), then the rooftop.
- **Projects**: name, level, repo, `sync` status (`simulated`, `no-repo`, `loading`, `ok`, `error`), board `cards`, `desks` with tablets, and `people` GitHub shows on open work.
- **Board columns**: Backlog, Ready, In Progress, In Review, Done, Blocked. Simulated QA sits in In Review with `detail: 'QA'`; merged is Done. Only the newest 12 Done cards are listed (`hiddenDone` counts the rest).
- **GitHub rules**, first match wins: closed issue → Done; `blocked` label → Blocked; an open, ready PR closes it → In Review; draft PR or `in progress`/`wip` label → In Progress; `ready` label or an assignee → Ready; else Backlog. A PR that closes none of the listed issues is its own card; closed unmerged PRs are left off. Priority comes only from labels such as `priority: high` or `P1`, else `null`.
- **Desks and tablets** exist only where an agent exists. Live projects have no agents yet, so `desks` is empty and nothing is invented.
- Use `selectOfficeState(inputs)` for a cached result; `projectOnFloor`, `deskById` and `cardsInColumn` help the 3D views.

## Verification

- `src/office/projects.test.ts`, `src/office/officeState.test.ts`: parsing, checks, storage, floors, every scenario in demo mode (tablet presence equals the app's presence), GitHub column rules, Done limit.
