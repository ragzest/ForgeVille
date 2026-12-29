import type { ErrandFrame } from '../characters/errands.ts';
import { hashString } from '../characters/errands.ts';
import type { PresenceLook } from '../characters/presentation.ts';

/**
 * The realistic office workers: rigged Microsoft Rocketbox people (MIT; see
 * `public/assets/CREDITS.md`) built by `scripts/assets/build-people.mjs`.
 * Pure data, so the choice of person and motion is testable without WebGL.
 */

export type Body = 'm' | 'f';

export interface PersonAsset {
  readonly id: string;
  readonly body: Body;
}

const FIRST: PersonAsset = { id: 'm-shirt', body: 'm' };

/** Every person the office can cast. Ids match the files in `public/assets/people/`. */
export const PEOPLE: readonly PersonAsset[] = [
  FIRST,
  { id: 'f-cardigan', body: 'f' },
  { id: 'm-denim', body: 'm' },
  { id: 'f-pink', body: 'f' },
  { id: 'm-sweater', body: 'm' },
  { id: 'f-blouse', body: 'f' },
  { id: 'm-argyle', body: 'm' },
  { id: 'f-jacket', body: 'f' },
  { id: 'm-tee', body: 'm' },
  { id: 'f-blazer', body: 'f' },
];

const BASE = `${import.meta.env.BASE_URL}assets/people/`;

export const personUrl = (person: PersonAsset) => `${BASE}${person.id}.glb`;
export const clipsUrl = (body: Body) => `${BASE}clips-${body}.glb`;

/** The person who works at an agent's desk: fixed per agent, and neighbours in desk order differ. */
export function personFor(agentId: string, index: number): PersonAsset {
  const offset = hashString(agentId) % PEOPLE.length;
  return PEOPLE[(index + offset) % PEOPLE.length] ?? FIRST;
}

/** Motion clips, by the names the build script gives them. */
export type Clip =
  | 'sit-work'
  | 'sit-think'
  | 'sit-stuck'
  | 'sit-relaxed'
  | 'stand'
  | 'walk'
  | 'talk'
  | 'phone'
  | 'drink'
  | 'stretch'
  | 'cheer';

/** Clips the person sits through, so they are placed on the chair rather than the floor. */
export const SEATED_CLIPS: ReadonlySet<Clip> = new Set(['sit-work', 'sit-think', 'sit-stuck', 'sit-relaxed']);

/** What the person is doing: the clip to play, and whether hands type on top of it. */
export interface Activity {
  readonly clip: Clip;
  readonly typing: boolean;
  /** Playback speed; walking follows the person's own pace. Defaults to 1. */
  readonly rate?: number;
}

/** Seconds one seated moment lasts before the person shifts, at most. */
const SHIFT_MIN = 9;
const SHIFT_SPAN = 12;

/**
 * Sitting still is never one loop: an idle or listening person shifts between
 * leaning back, thinking and reading the screen, each for 9–21 s, in an order
 * and rhythm of their own. Seeded from the agent id, so it is the same on
 * every run, and neighbours never shift in step.
 */
export function seatedIdleClip(agentId: string, t: number, moods: readonly Clip[] = IDLE_MOODS): Clip {
  const seed = hashString(`idle|${agentId}`);
  const span = SHIFT_MIN + (seed % 1000) / 1000 * SHIFT_SPAN;
  const step = Math.floor((t + (seed % 97)) / span);
  const pick = hashString(`${agentId}|${String(step)}`) % moods.length;
  return moods[pick] ?? 'sit-relaxed';
}

/** What an idle person at their desk drifts between. */
export const IDLE_MOODS: readonly Clip[] = ['sit-relaxed', 'sit-relaxed', 'sit-think', 'sit-work'];
/** What someone listening in a meeting drifts between. */
export const MEETING_MOODS: readonly Clip[] = ['sit-think', 'sit-think', 'sit-relaxed'];

/**
 * The motion for the agent's derived look, or for the errand under way.
 * Under reduced motion people still hold a pose, but nothing loops on top.
 */
export function activityFor(look: PresenceLook, errand: ErrandFrame | null): Activity {
  if (errand) {
    if (errand.stage !== 'there') return { clip: 'walk', typing: false };
    switch (errand.kind) {
      case 'coffee':
        return { clip: 'drink', typing: false };
      case 'stretch':
        return { clip: 'stretch', typing: false };
      case 'chat':
        return { clip: 'talk', typing: false };
      case 'phone':
        return { clip: 'phone', typing: false };
      case 'break':
        return { clip: 'sit-relaxed', typing: false };
    }
  }
  switch (look.pose) {
    case 'typing':
      return { clip: 'sit-work', typing: look.motion === 'typing' };
    case 'leaning-back':
      return { clip: 'sit-relaxed', typing: false };
    case 'slumped':
      return { clip: 'sit-stuck', typing: false };
    case 'arms-crossed':
    case 'reading':
      return { clip: 'sit-think', typing: false };
    case 'cheering':
      return { clip: 'cheer', typing: false };
  }
}
