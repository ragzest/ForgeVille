import { FLOOR, overviewHeight, overviewTurned } from '../layout.ts';

/**
 * Camera framing and easing, kept pure so it is tested without WebGL.
 * The rig computes where the camera *should* be each frame (a shot) and eases
 * the real camera towards it, so view changes and zone jumps glide instead of
 * cutting. Units are metres and seconds; yaw 0 faces north (-z).
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where the camera stands and the point it looks at. */
export interface Shot {
  readonly position: Vec3;
  readonly target: Vec3;
}

/** Overview orbit: angles in radians, distance as a multiple of the framing distance. */
export interface Orbit {
  /** Direction the camera looks from, about +y; 0 = from the south looking north. */
  readonly azimuth: number;
  /** Height above the floor plane; π/2 is straight down. */
  readonly elevation: number;
  /** 1 frames the whole floor; smaller is closer. */
  readonly zoom: number;
}

export const ORBIT_LIMITS = {
  minElevation: (28 * Math.PI) / 180,
  maxElevation: (88 * Math.PI) / 180,
  minZoom: 0.4,
  maxZoom: 1.35,
} as const;

/** A three-quarter view from the south-east: shows desks, people and walls, not just roofs of furniture. */
export function defaultOrbit(aspect: number): Orbit {
  // Portrait screens look along the long axis, from the east, so the floor fits.
  const azimuth = overviewTurned(aspect) ? Math.PI / 2 : 0.32;
  return { azimuth, elevation: (58 * Math.PI) / 180, zoom: 1 };
}

/** Radians of orbit per pixel of drag. */
export const ORBIT_SENSITIVITY = 0.006;

/** Applies a drag (pixels) to the orbit, keeping it inside its limits. */
export function dragOrbit(orbit: Orbit, dx: number, dy: number, sensitivity = ORBIT_SENSITIVITY): Orbit {
  const elevation = clamp(orbit.elevation + dy * sensitivity, ORBIT_LIMITS.minElevation, ORBIT_LIMITS.maxElevation);
  return { ...orbit, azimuth: orbit.azimuth - dx * sensitivity, elevation };
}

/** Applies a wheel step (positive zooms out), multiplicatively so each notch feels the same. */
export function zoomOrbit(orbit: Orbit, wheelDelta: number): Orbit {
  const zoom = clamp(orbit.zoom * Math.exp(wheelDelta * 0.0012), ORBIT_LIMITS.minZoom, ORBIT_LIMITS.maxZoom);
  return { ...orbit, zoom };
}

/**
 * Camera for the overview: orbits the floor's centre. The distance is the one
 * that fits the floor seen from straight above, a little shorter for tilted
 * views since the far half recedes.
 */
export function overviewShot(orbit: Orbit, fovDegrees: number, aspect: number): Shot {
  const fit = overviewHeight(fovDegrees, aspect, 1.02);
  // A tilted, turned floor spreads wider on screen than one seen from straight above.
  const tilt = 1 + 0.9 * (1 - Math.sin(orbit.elevation)) + 0.1 * Math.abs(Math.sin(orbit.azimuth * 2));
  const distance = fit * tilt * orbit.zoom;
  const flat = Math.cos(orbit.elevation) * distance;
  // Perspective makes the near half of the floor loom larger, so aim a little
  // towards the camera to keep the near edge on screen.
  const lead = Math.min(FLOOR.depth * 0.12, flat * 0.16);
  const target = { x: Math.sin(orbit.azimuth) * lead, y: 0, z: Math.cos(orbit.azimuth) * lead };
  return {
    position: {
      x: target.x + Math.sin(orbit.azimuth) * flat,
      y: Math.sin(orbit.elevation) * distance,
      z: target.z + Math.cos(orbit.azimuth) * flat,
    },
    target,
  };
}

/** First-person shot from a standing pose. */
export function eyeShot(pose: { x: number; z: number; yaw: number; pitch: number }, eyeHeight: number): Shot {
  const cp = Math.cos(pose.pitch);
  return {
    position: { x: pose.x, y: eyeHeight, z: pose.z },
    target: {
      x: pose.x - Math.sin(pose.yaw) * cp,
      y: eyeHeight + Math.sin(pose.pitch),
      z: pose.z - Math.cos(pose.yaw) * cp,
    },
  };
}

/** Per-frame blend factor for exponential easing with the given time constant (seconds). 0 → snap. */
export function easeFactor(dt: number, timeConstant: number): number {
  if (timeConstant <= 0) return 1;
  return 1 - Math.exp(-Math.max(dt, 0) / timeConstant);
}

/** How the camera eases: tight while walking, slow and cinematic for jumps and view changes. */
export const EASE = {
  /** Walking and mouse look: barely there, just removes jitter. */
  walk: 0.035,
  /** Zone jumps, entering and leaving the overview. */
  glide: 0.32,
  /** Overview orbit and zoom while dragging. */
  orbit: 0.09,
  /** How long after a jump or view change the glide easing applies. */
  glideSeconds: 1.6,
} as const;

/**
 * Extra height while gliding between distant points, so the camera rises
 * over desks and people instead of passing through them, then settles.
 */
export function glideLift(remaining: number): number {
  return Math.min(remaining * 0.22, 1.4);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Shoulder camera distances, in metres. */
export const THIRD_PERSON = {
  /** Behind the visitor. */
  back: 2.4,
  /** Above the floor at level pitch. */
  height: 1.95,
  /** To the right, so the visitor does not block the middle of the view. */
  side: 0.45,
  /** How far ahead the camera aims. */
  ahead: 2.2,
  /** Never closer to a wall than this. */
  wallMargin: 0.25,
} as const;

/**
 * Over-the-shoulder shot behind the visitor. Looking down raises the camera
 * and looking up lowers it, like a game camera on a boom. The camera stays
 * inside the room's walls, so it never shows the outside of the building.
 */
export function thirdPersonShot(
  pose: { x: number; z: number; yaw: number; pitch: number },
  bounds: { halfWidth: number; halfDepth: number } = { halfWidth: FLOOR.width / 2, halfDepth: FLOOR.depth / 2 },
): Shot {
  const fx = -Math.sin(pose.yaw);
  const fz = -Math.cos(pose.yaw);
  // Right of forward (-sin, -cos) is (cos, -sin).
  const rx = Math.cos(pose.yaw);
  const rz = -Math.sin(pose.yaw);
  const boom = clamp(-pose.pitch, -0.6, 1.1);
  const back = THIRD_PERSON.back * (1 - 0.25 * Math.max(0, boom));
  const m = THIRD_PERSON.wallMargin;
  const position = {
    x: clamp(pose.x - fx * back + rx * THIRD_PERSON.side, -bounds.halfWidth + m, bounds.halfWidth - m),
    y: clamp(THIRD_PERSON.height + boom * 1.3, 1.1, 2.75),
    z: clamp(pose.z - fz * back + rz * THIRD_PERSON.side, -bounds.halfDepth + m, bounds.halfDepth - m),
  };
  const ahead = THIRD_PERSON.ahead;
  return {
    position,
    target: {
      x: pose.x + fx * ahead + rx * THIRD_PERSON.side * 0.5,
      y: 1.35 + Math.sin(pose.pitch) * ahead,
      z: pose.z + fz * ahead + rz * THIRD_PERSON.side * 0.5,
    },
  };
}
