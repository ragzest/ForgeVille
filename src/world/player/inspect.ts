import type { LandmarkId, Point2 } from '../layout.ts';
import type { Shot, Vec3 } from './camera.ts';

/**
 * Close-up camera shots for inspecting an object: where the camera stands and
 * what it frames. Pure data, tested without WebGL. Desks all face north (-z),
 * with the chair to the south.
 */
export interface InspectShot extends Shot {
  /** Floor point the visitor ends up on, so walking resumes from the object. */
  readonly stand: Point2;
  /** Leave room for a side panel by framing the object left of centre. */
  readonly besidePanel: boolean;
}

/** Over the shoulder of whoever sits at the desk: monitors, tablet, keyboard and the person all in frame. */
export function deskShot(slot: Point2): InspectShot {
  return {
    position: { x: slot.x + 1.0, y: 1.85, z: slot.z + 2.05 },
    target: { x: slot.x - 0.1, y: 0.95, z: slot.z - 0.15 },
    stand: { x: slot.x, z: slot.z + 1.45 },
    besidePanel: true,
  };
}

/** Landmark shots, hand-framed for each object. */
export const LANDMARK_SHOTS: Readonly<Partial<Record<LandmarkId, InspectShot>>> = {
  // Square on to the whole wall board from the middle of the room; its panel is wide, so no side offset.
  board: {
    position: { x: -7.6, y: 1.75, z: -2 },
    target: { x: -11.7, y: 1.45, z: -2 },
    stand: { x: -10.5, z: -2 },
    besidePanel: false,
  },
  'qa-screen': {
    position: { x: 8.9, y: 1.7, z: -3.9 },
    target: { x: 8.5, y: 1.55, z: -6.9 },
    stand: { x: 8.5, z: -5.55 },
    besidePanel: true,
  },
  'status-display': {
    position: { x: -0.6, y: 1.6, z: 4.4 },
    target: { x: -1, y: 1.15, z: 6.8 },
    stand: { x: -1, z: 5.6 },
    besidePanel: true,
  },
  reception: {
    position: { x: 6.4, y: 1.7, z: 4.2 },
    target: { x: 9.2, y: 1.0, z: 5 },
    stand: { x: 7.6, z: 5 },
    besidePanel: true,
  },
};

/**
 * Turns a shot so its subject sits in the middle of the part of the screen a
 * side panel leaves free. `panelFraction` is the share of the screen width the
 * panel covers on the right.
 */
export function frameBesidePanel(shot: Shot, panelFraction: number, fovDegrees: number, aspect: number): Shot {
  if (panelFraction <= 0) return shot;
  const dx = shot.target.x - shot.position.x;
  const dz = shot.target.z - shot.position.z;
  const flat = Math.hypot(dx, dz);
  if (flat === 0) return shot;
  const tanHalfH = Math.tan((fovDegrees * Math.PI) / 360) * aspect;
  // The subject should land at screen x = -panelFraction (in -1..1 NDC); turn the view right by that angle.
  const angle = Math.atan(panelFraction * tanHalfH);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Rotate the flat look direction clockwise seen from above (towards the camera's right).
  const rx = dx * cos - dz * sin;
  const rz = dx * sin + dz * cos;
  const target: Vec3 = { x: shot.position.x + rx, y: shot.target.y, z: shot.position.z + rz };
  return { position: shot.position, target };
}
