import { describe, expect, it } from 'vitest';
import type { ErrandFrame } from '../characters/errands.ts';
import { presenceLook } from '../characters/presentation.ts';
import { activityFor, IDLE_MOODS, MEETING_MOODS, PEOPLE, personFor, SEATED_CLIPS, seatedIdleClip } from './cast.ts';
import { KEYBOARD_POSE, typingBurst, typingPose, TYPING_BONES } from './typing.ts';

const calm = { celebrating: false, reducedMotion: false };
const frame = (stage: ErrandFrame['stage'], kind: ErrandFrame['kind'] = 'coffee'): ErrandFrame => ({
  kind,
  lift: 0,
  stage,
  position: { x: 0, z: 0 },
  yaw: 0,
  progress: 0.5,
});

describe('personFor', () => {
  it('gives a desk the same person every time', () => {
    expect(personFor(3)).toBe(personFor(3));
  });

  it('never repeats a person on a floor of up to ten desks', () => {
    const ten = Array.from({ length: 10 }, (_, i) => personFor(i).id);
    expect(new Set(ten).size).toBe(10);
    expect(PEOPLE).toHaveLength(10);
  });
});

describe('activityFor', () => {
  it('sits and types while working', () => {
    expect(activityFor(presenceLook('working', calm), null)).toEqual({ clip: 'sit-work', typing: true });
  });

  it('keeps hands still under reduced motion', () => {
    expect(activityFor(presenceLook('working', { ...calm, reducedMotion: true }), null).typing).toBe(false);
  });

  it('shows each presence with its own seated clip', () => {
    expect(activityFor(presenceLook('idle', calm), null).clip).toBe('sit-relaxed');
    expect(activityFor(presenceLook('blocked', calm), null).clip).toBe('sit-stuck');
    expect(activityFor(presenceLook('reviewing', calm), null).clip).toBe('sit-think');
    expect(activityFor(presenceLook('awaiting_review', calm), null).clip).toBe('sit-think');
  });

  it('cheers a fresh merge', () => {
    expect(activityFor(presenceLook('working', { ...calm, celebrating: true }), null).clip).toBe('cheer');
  });

  it('walks to and from an errand and does it when there', () => {
    const idle = presenceLook('idle', calm);
    expect(activityFor(idle, frame('out')).clip).toBe('walk');
    expect(activityFor(idle, frame('back')).clip).toBe('walk');
    expect(activityFor(idle, frame('there', 'coffee')).clip).toBe('drink');
    expect(activityFor(idle, frame('there', 'stretch')).clip).toBe('stretch');
    expect(activityFor(idle, frame('there', 'chat')).clip).toBe('talk');
  });

  it('marks only the desk clips as seated', () => {
    expect(SEATED_CLIPS.has('sit-work')).toBe(true);
    expect(SEATED_CLIPS.has('walk')).toBe(false);
  });
});

describe('typing', () => {
  it('opens both hands out to the keyboard, mirrored left and right', () => {
    const turn = (bone: string) => KEYBOARD_POSE.find((p) => p.bone === bone);
    for (const p of KEYBOARD_POSE.filter((q) => q.bone.includes('_L_'))) {
      const other = turn(p.bone.replace('_L_', '_R_'));
      expect(other?.y).toBeCloseTo(-p.y, 6);
      expect(other?.x).toBeCloseTo(p.x, 6);
    }
    expect(Math.abs(turn('Bip01_L_Forearm')?.y ?? 0)).toBeGreaterThan(0.1);
  });

  it('pauses between bursts of keys', () => {
    const samples = Array.from({ length: 400 }, (_, i) => typingBurst(i * 0.05));
    expect(samples).toContain(true);
    expect(samples).toContain(false);
  });

  it('only ever bends a finger a little', () => {
    for (const bone of TYPING_BONES) {
      for (let t = 0; t < 10; t += 0.1) expect(Math.abs(typingPose(bone, t))).toBeLessThanOrEqual(0.35);
    }
  });
});

describe('sitting idle', () => {
  it('shifts between moods over time, in a rhythm of its own per person', () => {
    const over = (id: string) => Array.from({ length: 40 }, (_, i) => seatedIdleClip(id, i * 5));
    const ada = over('agent-ada');
    expect(new Set(ada).size).toBeGreaterThan(1);
    expect(ada.every((c) => IDLE_MOODS.includes(c))).toBe(true);
    expect(over('agent-bruno')).not.toEqual(ada);
    // Same person, same moment: same mood.
    expect(over('agent-ada')).toEqual(ada);
  });

  it('only drifts between seated clips, so nobody stands up in their chair', () => {
    for (const moods of [IDLE_MOODS, MEETING_MOODS]) for (const c of moods) expect(SEATED_CLIPS.has(c)).toBe(true);
  });
});
