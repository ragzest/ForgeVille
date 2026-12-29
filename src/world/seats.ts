import type { Point2 } from './layout.ts';

/**
 * Seats outside the workstations that agents can use: stools, cafe chairs,
 * booth benches, sofas. `yaw` follows `errands.ts`: 0 faces north (-z), and
 * the sitter faces along (-sin yaw, -cos yaw). `approach` is a standing
 * point clear of every player collider, from which the agent sits down.
 */
export type SeatKind = 'stool' | 'cafe-chair' | 'booth' | 'sofa' | 'armchair';

export interface Seat {
  readonly id: string;
  readonly kind: SeatKind;
  readonly position: Point2;
  readonly yaw: number;
  /** Height of the sitting surface, in metres (desk chairs are about 0.45). */
  readonly seatHeight: number;
  readonly approach: Point2;
}
