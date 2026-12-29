/**
 * Typing, layered over the seated clip (Rocketbox has no typing capture): the
 * fingers tap out of step and the wrists bob a little. Bursts of keys with
 * short pauses, like the cartoon characters had. Angles in radians, about each
 * bone's own bend axis.
 */

import { typingBurst } from '../characters/presentation.ts';

export { typingBurst };

const FINGERS = ['1', '2', '3', '4'] as const;

/** Sanitised bone names (three.js turns spaces into underscores). */
export const TYPING_BONES: readonly string[] = [
  'Bip01_L_Hand',
  'Bip01_R_Hand',
  ...FINGERS.flatMap((f) => [`Bip01_L_Finger${f}`, `Bip01_R_Finger${f}`, `Bip01_L_Finger${f}1`, `Bip01_R_Finger${f}1`]),
];


/** Extra bend for one bone at time `t`, or 0 between bursts. */
export function typingPose(bone: string, t: number): number {
  if (!typingBurst(t)) return 0;
  const left = bone.includes('_L_');
  const side = left ? 0 : 1.9;
  if (bone.endsWith('Hand')) return Math.sin(t * 9 + side) * 0.035;
  const digit = /Finger(\d)/.exec(bone)?.[1] ?? '1';
  const finger = Number(digit);
  // Each finger strikes at its own moment; a strike is a quick dip and return.
  const wave = Math.sin(t * 13 + finger * 1.7 + side);
  const strike = Math.max(0, wave) ** 4;
  const tip = bone.length > `Bip01_L_Finger${digit}`.length ? 0.6 : 1;
  return strike * 0.32 * tip;
}
