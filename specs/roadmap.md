# Roadmap

Build top to bottom. Stories inside an epic stay in order unless the story says otherwise. E11 is lifted only through the RA stories.

Status key: `todo` | `in-progress` | `done`

## Milestone 0 — simulated office

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 1 | [E01](epics/E01-foundation.md) | Foundation | done |
| 1.1 | [S01-01](stories/S01-01-scaffold-app.md) | Scaffold the app and quality scripts | done |
| 1.2 | [S01-02](stories/S01-02-app-shell.md) | App shell, loading, and WebGL fallback | done |
| 2 | [E02](epics/E02-domain.md) | Domain and mock workflow | done |
| 2.1 | [S02-01](stories/S02-01-domain-types.md) | Domain types and snapshot | done |
| 2.2 | [S02-02](stories/S02-02-transitions.md) | Task transitions and agent presence | done |
| 2.3 | [S02-03](stories/S02-03-merge-policy.md) | Pull-request policy and QA failure | done |
| 2.4 | [S02-04](stories/S02-04-metrics.md) | Mission-control metrics | done |
| 2.5 | [S02-05](stories/S02-05-mock-service.md) | Mock service, scenarios, and effect guard | done |
| 3 | [E03](epics/E03-office.md) | 3D office | done |
| 3.1 | [S03-01](stories/S03-01-office-shell.md) | Lit office shell and zone layout | done |
| 3.2 | [S03-02](stories/S03-02-furnishings.md) | Desks, board, QA corner, meeting area | done |
| 3.3 | [S03-03](stories/S03-03-characters.md) | Characters bound to agent presence | done |
| 3.4 | [S03-04](stories/S03-04-themed-floors.md) | Themed floors, cel-shaded look, live displays | done |
| 4 | [E04](epics/E04-navigation.md) | Movement and navigation | done |
| 4.1 | [S04-01](stories/S04-01-player-controls.md) | Walk, look, run, pointer lock | done |
| 4.2 | [S04-02](stories/S04-02-interact.md) | Proximity interaction and hints | done |
| 4.3 | [S04-03](stories/S04-03-overview-and-2d.md) | Overview, zone travel, and 2D alternative | done |
| 5 | [E05](epics/E05-desks.md) | Agent desks | done |
| 5.1 | [S05-01](stories/S05-01-agent-panel.md) | Desk detail panel | done |
| 5.2 | [S05-02](stories/S05-02-terminal.md) | Simulated terminal | done |
| 5.3 | [S05-03](stories/S05-03-session-commands.md) | Pause, resume, interrupt | done |
| 6 | [E06](epics/E06-board.md) | Kanban whiteboard | done |
| 6.1 | [S06-01](stories/S06-01-board.md) | Board from snapshot | done |
| 6.2 | [S06-02](stories/S06-02-task-moves.md) | Inspect and simulate valid moves | done |
| 7 | [E07](epics/E07-qa-pr.md) | QA lab and pull-request theatre | done |
| 7.1 | [S07-01](stories/S07-01-pr-panel.md) | Pull-request detail panel | done |
| 7.2 | [S07-02](stories/S07-02-merge-actions.md) | Merge and request-changes actions | done |
| 8 | [E08](epics/E08-mission-control.md) | Mission control | done |
| 8.1 | [S08-01](stories/S08-01-mission-control.md) | Overlay metrics and event feed | done |
| 9 | [E09](epics/E09-vertical-slice.md) | Cohesive prototype | done |
| 9.1 | [S09-01](stories/S09-01-scenario-switcher.md) | Scenario switcher across all views | done |
| 9.2 | [S09-02](stories/S09-02-polish.md) | Visual polish, reduced motion, empty states | done |
| 9.3 | [S09-03](stories/S09-03-e2e.md) | End-to-end walkthrough | done |
| 9.4 | [S09-04](stories/S09-04-readme.md) | Operator README | done |

## Milestone 0.5 — living building

Starts after E09. It adds delight on top of a complete floor and never changes workflow rules.

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 10 | [E10](epics/E10-living-building.md) | Living building | done |
| 10.1 | [S10-01](stories/S10-01-multi-project-floors.md) | Multi-project floors | done |
| 10.2 | [S10-02](stories/S10-02-day-and-ambient-life.md) | Time of day and ambient life | done |
| 10.3 | [S10-03](stories/S10-03-quality-tiers.md) | Quality tiers and screen glow | done |

## Milestone 0.6 — realistic office

Reimagines the look on top of the finished prototype. Presentation only: no workflow rule changes.

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 12 | [E12](epics/E12-realistic-office.md) | Realistic office | in progress |
| 12.1 | S12-01 | Physically based materials and light | done |
| 12.2 | S12-02 | CC0 textures for floors, rugs, desks, and ceilings | done |
| 12.3 | S12-04 | Realistic rigged people and photographed office light | done |
| 12.4 | S12-03 | Realistic furniture, contact shadows, and dark glass signage | done |
| 12.5 | S12-08 | Ambient occlusion and window-only sunlight | done |
| 12.6 | S12-09 | Ceiling detail: framed LED panels, T-bar tiles, sprinklers, grilles | done |
| 12.7 | S12-10 | Wall finishes: oak slat wall, felt acoustic panels, accent lift wall; no floor print | done |
| 12.8 | S12-11 | Warmer light with contrast (ACES filmic, less flat fill) and linear pendants over desks | done |
| 12.9 | S12-12 | Modelled workstations: mesh-back chairs, white sit-stand frames, thin-bezel monitors, aluminium keyboards | done |
| 12.10 | S12-13 | Speed pass: lighter people textures, phone pixel-ratio cap | done |
| 12.11 | S12-14 | Smooth edges under ambient occlusion (4× MSAA), office-appropriate outfits, no repeats per floor | done |
| 12.12 | S12-15 | A tablet on every desk: name, role, status, current task, progress along the board and activity, from the office state | done |
| 12.13 | S12-16 | The user's reference photos: warm oak floor, oak egg-crate ceiling with white bulkheads and warm strips, solid oak bench desks, light grey mesh chairs, streaked carpet, charcoal and walnut walls, framed art | done |
| 12.14 | S12-17 | Meeting room shell from reference photo 2: walnut slats curving into a slatted ceiling, warm cove, recessed display, herringbone oak floor | done |

## Milestone 0.7 — projects and GitHub

Users create projects, connect a GitHub repository to each, and each project gets a floor. Real data only: nothing about a connected repo is invented.

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 13.1 | [PG-01](stories/PG-01-projects-and-office-state.md) | Projects and the OfficeState interface | done |
| 13.2 | [PG-02](stories/PG-02-github-sync.md) | Sync issues and pull requests from GitHub | done |
| 13.3 | [PG-03](stories/PG-03-projects-panel.md) | Create and manage projects in the app | done |
| 13.4 | [PG-04](stories/PG-04-mission-control-portfolio.md) | Mission control shows every project | done |
| 13.5 | [PG-05](stories/PG-05-github-desks.md) | Desks and tablets for real people | done |

## Milestone 0.8 — camera and exploring

Presentation only. Makes the office explorable like a premium simulation: realistic interface, smooth camera, inspection of desks, agents and tasks. See [CAM stories](stories/CAM-camera-and-exploring.md).

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 14.1 | CAM-01 | Realistic interface: full-window office, glass HUD, Inter | done |
| 14.2 | CAM-02 | Smooth camera, gliding travel, cinematic overview | done |
| 14.3 | CAM-03 | Click agents, desks, tablets and tasks to inspect them | done |
| 14.4 | CAM-04 | Third-person camera | done |

## Milestone 0.9 — real coding sessions

The owner's real Claude Code and Codex sessions on the desk monitors, read-only, through a local helper. Code and secrets stay on the owner's computer. This is the follow-up spec E11 asks for; it does not start E11. See [LS stories](stories/LS-live-sessions.md).

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 15.1 | LS-01 | Spec, step format, session line readers, secret masking | done |
| 15.2 | LS-02 | The helper: follow session files, local feed with pairing code | done |
| 15.3 | LS-03 | Real sessions at desks on the matching project floor | done |
| 15.4 | LS-04 | People at session desks; session count in mission control | done |

## Milestone 1 — real agents

Hired agents take a task from the office to a merged pull request on the owner's computer, with the owner's Claude Code and Codex. This lifts [E11](epics/E11-future-boundary.md) through its follow-up spec. See [RA stories](stories/RA-real-agents.md).

| Order | Id | Title | Status |
| --- | --- | --- | --- |
| 16.1 | RA-01 | Spec, task machine, merge gate, limits, work picking | done |
| 16.2 | RA-02 | Agent runner `npm run agents` | not started |
| 16.3 | RA-03 | New task from the office becomes a GitHub issue | not started |
| 16.4 | RA-04 | Pull request, second agent's review, checks, merge | not started |
| 16.5 | RA-05 | Hired agents at desks | not started |
| 16.6 | RA-06 | CEO hiring desk, Stop all, usage | not started |
| 16.7 | RA-07 | CEO hires on its own | not started |

## Parallelism

After S02-05, world stories (E03, E04) and panel stories (E05–E08) can proceed in parallel only if they both read the store and neither invents domain rules. Prefer finishing E02 and E04 before polishing E09.

## Increment rule

Each story should leave `npm run typecheck`, `npm run lint`, and `npm test` passing once those scripts exist (S01-01). A story that cannot be exercised yet still needs a unit test or a documented manual check in the story's verification section.
