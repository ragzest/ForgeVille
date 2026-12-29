# CAM: camera and exploring

Part of the photoreal brief (sections 7 "Camera" and 8 "Interactive office experience"). Presentation only: nothing here writes workflow state or invents data.

## CAM-01 Realistic interface

- On screens 900 px and wider, the 3D office fills the window; the header and navigation toolbar float over it as smoked glass. Narrow screens keep them stacked.
- No ink outlines, hard offset shadows or bright pill buttons: hairline edges, soft shadows, graphite primary buttons, frosted panels with a thin floor-accent bar.
- Inter replaces Fredoka for UI and in-world painted text.
- All panel text keeps 4.5:1 contrast (`e2e/polish.spec.ts`, `src/ui/tokens.test.ts`).
- Screenshots: `docs/screenshots/cam-01/`.

## CAM-02 Smooth camera and cinematic overview

- Zone jumps glide the camera along an eased path instead of teleporting; mouse look and walking are smoothed.
- Overview is an angled, cinematic view of the floor that the visitor can orbit and zoom; switching to and from walk mode flies between the two.
- Reduced motion: every glide is instant.

## CAM-03 Inspect anything

- Clicking an agent, desk, tablet, the Kanban board or a screen in the 3D office flies the camera to a close view of it and opens its panel.
- Tasks open their details, with the pull request link when one exists (real data only).

## CAM-04 Third-person camera

- A toolbar toggle (or V) switches between first person and a shoulder camera behind the visitor, a real rigged person who walks and stands; the camera stays inside the room's walls.
- The visitor's body also replaces the old green cone marker in the overview.
