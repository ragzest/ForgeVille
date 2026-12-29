import type { Point2 } from '../layout.ts';
import type { ErrandPlan } from './errands.ts';
import type { MeetingSeat } from './meetings.ts';
import type { Accessory, PresenceLook } from './presentation.ts';

/** Everything one agent's person at a desk is drawn from. Plain data from the snapshot. */
export interface CharacterProps {
  agentId: string;
  name: string;
  /** Desk slot; the character sits on the chair south of it, facing the monitor. */
  slot: Point2;
  accessory: Accessory;
  shirt: string;
  hair: string;
  /** Runtime accent, for the dot on the name tag. */
  accent: string;
  /** Name tag text, e.g. `Ada · LN-2`. */
  tag: string;
  look: PresenceLook;
  /** What this agent does between tasks, when idle. Null keeps it in its chair. */
  errand: ErrandPlan | null;
  /** Id of the merge this agent is celebrating; each one plays one confetti burst at the desk. */
  confetti: string | null;
  /**
   * The meeting this agent is in: where they sit, how they walk there from
   * their desk, their place among the attendees and where everyone sits (so
   * they can look at whoever is talking). Null at the desk.
   */
  meeting: {
    readonly id: string;
    readonly seat: MeetingSeat;
    readonly route: readonly Point2[];
    readonly place: number;
    readonly table: readonly Point2[];
  } | null;
  /** Walking pace, metres per second. */
  pace: number;
  /** Offsets the motion loop so neighbours don't move in step. */
  phase: number;
}
