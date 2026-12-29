import type { Point2 } from './layout.ts';
import { CAFE_SEATS, RECEPTION_SEATS } from './cafe.ts';
import { BOOTH_SEATS, WINDOW_SEATS } from './booths.ts';
import { KITCHEN_SEATS } from './kitchen.ts';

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

/** Every seat outside the workstations, on every floor. */
export const SEATS: readonly Seat[] = [...KITCHEN_SEATS, ...CAFE_SEATS, ...RECEPTION_SEATS, ...WINDOW_SEATS, ...BOOTH_SEATS];
