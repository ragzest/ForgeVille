/** Lift ride timing, shared by the ride animation and its tests. */

/** Door close and open, in milliseconds; matches the CSS transition. */
export const DOOR_MS = 450;
/** Time to pass one floor. */
export const FLOOR_MS = 550;

/** How long a ride between two levels keeps the doors shut. */
export function travelMs(fromLevel: number, toLevel: number): number {
  return Math.max(1, Math.abs(toLevel - fromLevel)) * FLOOR_MS;
}

/** The levels a lantern shows on the way, the starting level first. */
export function levelsPassed(fromLevel: number, toLevel: number): number[] {
  const step = toLevel >= fromLevel ? 1 : -1;
  const levels: number[] = [];
  for (let l = fromLevel; l !== toLevel + step; l += step) levels.push(l);
  return levels;
}
