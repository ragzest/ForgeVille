/**
 * Who has the floor in a meeting. Turns pass around the table every 6 to 11
 * seconds, never to the same person twice in a row, and everyone in the room
 * works it out the same way from the meeting id and the clock. Presentation
 * only: what is said is not simulated, only that people take turns.
 */

import { hashString } from './errands.ts';

export const TURN_MIN = 6;
export const TURN_SPAN = 5;

/** Index of the attendee speaking at time `t` (seconds), among `count` attendees. */
export function speakerAt(meetingId: string, count: number, t: number): number {
  if (count < 2) return 0;
  const seed = hashString(`talk|${meetingId}`);
  // Each turn has its own length; walk forward from a fixed origin, cycle by cycle.
  const lengths = Array.from({ length: 8 }, (_, k) => TURN_MIN + (hashString(`${String(seed)}|${String(k)}`) % 1000) / 1000 * TURN_SPAN);
  const cycle = lengths.reduce((a, b) => a + b, 0);
  const round = Math.floor(t / cycle);
  let local = t - round * cycle;
  let k = 0;
  while (k < lengths.length - 1 && local >= (lengths[k] ?? 0)) local -= lengths[k++] ?? 0;
  const turn = round * lengths.length + k;
  // Round the table, skipping one extra place each lap, so the order changes
  // from lap to lap and nobody speaks twice in a row.
  const step = count === 2 ? turn : turn + Math.floor(turn / count);
  return (seed + step) % count;
}

/** Whom attendee `place` looks at: the speaker, or, for the speaker, someone they are telling. */
export function listenerFocus(meetingId: string, count: number, place: number, t: number): number {
  const speaker = speakerAt(meetingId, count, t);
  if (place !== speaker) return speaker;
  // The speaker shifts between listeners every couple of seconds.
  const k = Math.floor(t / 2.5);
  const others = Array.from({ length: count }, (_, i) => i).filter((i) => i !== place);
  return others[hashString(`${meetingId}|look|${String(k)}`) % others.length] ?? place;
}
