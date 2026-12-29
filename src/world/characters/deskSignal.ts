import type { MarkTone } from './presentation.ts';
import { DESK } from '../layout.ts';
import { DESK_MONITOR, MONITOR_SCREEN, MONITOR_SCREEN_Y } from '../props.ts';

/**
 * A desk status light, like the small USB "busy lights" people clip to a
 * monitor: dark when all is well, a steady amber while their work waits for
 * review, and a slow red pulse when they are blocked. It follows the agent's
 * derived presence and nothing else. Pure, so it is testable without WebGL.
 */

export type SignalState = 'off' | 'waiting' | 'blocked';

export function signalFor(tone: MarkTone): SignalState {
  if (tone === 'danger') return 'blocked';
  if (tone === 'amber') return 'waiting';
  return 'off';
}

export const SIGNAL_COLOR: Readonly<Record<SignalState, string>> = {
  off: '#2a2d33',
  waiting: '#f5a524',
  blocked: '#ff3b30',
};

/** Seconds per red pulse: slow enough to read as "needs attention", never as an alarm. */
export const PULSE_SECONDS = 2.4;

/** Brightness of the light at time `t`, 0–1. Steady unless blocked; still under reduced motion. */
export function signalLevel(state: SignalState, t: number, reducedMotion: boolean): number {
  if (state === 'off') return 0;
  if (state === 'waiting' || reducedMotion) return 1;
  return 0.55 + 0.45 * Math.sin((t / PULSE_SECONDS) * Math.PI * 2) ** 2;
}

/** Where the light sits, from the desk slot: on the top right corner of the monitor. */
export const SIGNAL_OFFSET = {
  x: DESK_MONITOR.x + MONITOR_SCREEN.width / 2 - 0.06,
  y: DESK.height + MONITOR_SCREEN_Y + MONITOR_SCREEN.height / 2 + 0.035,
  z: DESK_MONITOR.z - 0.012,
} as const;
