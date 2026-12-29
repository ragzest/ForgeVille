# E12 — Realistic office

Status: in progress

## Outcome

The office stops looking like a cartoon and starts looking like a real place: physically lit materials, real textures, believable furniture and people, a convincing view outside, and soft light and shadow. It stays fast: each step is measured against the one before it, and anything expensive sits behind the quality tiers.

## Why now

Every earlier epic is done and the owner asked for a realistic look, built in small, tested, merged steps. Workflow rules, the store, and the panels do not change.

## Stories

Each story is one small pull request, merged once its checks pass.

| Id | Title | Status |
| --- | --- | --- |
| S12-01 | Physically based materials, environment light, realistic palettes, no ink outlines | done |
| S12-02 | CC0 textures for floors, rugs, desks, and ceilings | done |
| S12-03 | Realistic furniture: desks, office chairs, monitors; contact shadows; signs as dark glass, not stickers | done |
| S12-04 | Realistic people: Rocketbox avatars with motion-captured clips, photographed office light (PR 32, built as S12-07) | done |
| S12-05 | Sky, city, and light polish | planned |
| S12-08 | Ambient occlusion on Medium and High; ceiling shades the room so sun enters through windows | done |
| S12-09 | Ceiling detail: recessed 600 × 1200 LED panels in a bezel, lit by day too; 2 × 2-tile T-bar texture; sprinkler heads and return-air grilles, merged (+3 draw calls) | done |
| S12-10 | Wall finishes (`world/wallFinish.ts`): vertical oak slats on black felt (west), tall felt acoustic panels (east), deep accent paint on the lift wall, chair rail removed, zone names no longer printed on the floor | done |
| S12-11 | ACES filmic tone mapping (exposure × 0.82), ambient share 0.35 → 0.1, hemisphere 0.5 → 0.35, environment 1.1 → 1.3 per hemi; a linear black pendant over each desk replaces the recessed panel there | done |
| S12-12 | `world/workstationGeometry.ts`: contoured seat, curved mesh back with lumbar and frame, spine, armrests, five-star base with twin-wheel casters; white powder-coat sit-stand frame with cable tray and a white pedestal with an oak top; thin-bezel monitor on a plate foot; low-profile aluminium keyboard with key caps and a mouse. Built once and instanced | done |
| S12-13 | People textures 1024 → 768 px (WebP q75, normals q85): ten people 6.5 → 3.6 MB with no visible change at desk distance. Phones (coarse pointer, short side < 600 px) cap the pixel ratio at 1.5× | done |
| S12-14 | N8AO's scene buffer gets 4× MSAA (it bypassed the canvas's antialiasing, so edges were jagged on every GPU at Medium and High). The argyle vest (read as an apron) and the long open cardigan give way to a white shirt (Business_Male_06) and a navy blazer (Business_Female_01). People go by desk order, so no outfit repeats on a floor of up to ten | done |
| S12-15 | Desk tablet on an aluminium stand right of the monitor. `screens/tablet.ts` turns the OfficeState `Tablet` (simulated or GitHub) into a face; `paintTablet` draws name, status dot and word, role, task key and title on two lines, a five-step board progress bar, activity and a SIMULATED/GITHUB tag. A desk OfficeState does not know shows "No status · Current assignment: none"; vacant desks stay dark. Repaints only when its content changes. Desk lamp and pen pot move to the back corner to make room | done |
| S12-16 | Style guide v4 (the user's four reference photos). Themes go dark and warm: charcoal walls, warm oak floors (stone on Ember Forge), walnut slat west wall, charcoal felt east wall, charcoal lift wall. Oak egg-crate ceiling texture, white bulkheads round the edge with warm light strips; recessed panels removed. Reusable hidden light: `cove.ts` + `CoveStrip.tsx` (glow strip + additive wash). Solid oak bench desks with slab ends; light grey mesh chairs on white frames; streaked grey desk carpet and rounded zone rugs (`rugs.ts`); framed abstract prints replace the slogan stickers; charcoal reception counter with a stone top and a warm strip. Tablets repaint at the monitors' throttled pace | done |
| S12-17 | `world/MeetingShell.tsx`: walnut slats up the meeting room's south wall, round a six-facet curve (r 0.55 m) and across a slatted ceiling at 2.84 m; a warm cove along the curve; the display centred on the table (x -8.6) in a dark recess with a walnut shelf; two linear ceiling lights; oak herringbone (`herringboneFloor`, reusable). The south wall's window goes, so the slat wall is solid like the photo | done |
| S12-06 | Speed pass: merged static geometry and load size | planned |

## Done when

- No toon materials or outlines remain, and the dev audit enforces it.
- Third-party assets are CC0 (or equally free), committed with their source in a `CREDITS.md` beside them, and small enough to load fast.
- Draw calls and triangles on floor 1 are at or below the pre-E12 baseline (913 calls, 117k triangles at Medium), and the added download is recorded in each pull request.
- Every pull request says what was measured. Software WebGL in CI cannot show real GPU frame rates.

## Out of scope

Real runtimes (E11) and changes to workflow rules.
