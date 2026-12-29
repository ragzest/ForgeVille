import type { Point2 } from '../layout.ts';
import type { ErrandPlan } from './errands.ts';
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
  /** Offsets the motion loop so neighbours don't move in step. */
  phase: number;
}
