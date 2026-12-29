import { LIFT_DOORS_X, FLOOR, type Point2 } from './layout.ts';

/**
 * Lift door logic, kept pure so it can be tested without a renderer.
 * 0 is shut, 1 is fully open.
 */

/** How close (metres, in plan) the visitor must stand for a lift to open its doors. */
export const LIFT_SENSOR_RANGE = 2.2;

/** Seconds a door takes to open or close completely. */
export const DOOR_SECONDS = 0.9;

/** Where a lift's door sensor sits: on the floor just in front of the door. */
export function liftSensor(index: number): Point2 {
  return { x: LIFT_DOORS_X[index] ?? 0, z: FLOOR.depth / 2 - 0.4 };
}

export interface LiftView {
  readonly view: string;
}

/** Whether a lift's doors should be open: the visitor is walking nearby. */
export function liftDoorTarget(index: number, visitor: Point2, nav: LiftView): number {
  if (nav.view !== 'walk') return 0;
  const sensor = liftSensor(index);
  return Math.hypot(visitor.x - sensor.x, visitor.z - sensor.z) < LIFT_SENSOR_RANGE ? 1 : 0;
}

/** Moves a door towards its target at a steady pace; the renderer eases the result. */
export function stepDoor(current: number, target: number, dt: number): number {
  const step = Math.min(dt, 0.1) / DOOR_SECONDS;
  if (current < target) return Math.min(target, current + step);
  if (current > target) return Math.max(target, current - step);
  return current;
}
