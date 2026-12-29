import { describe, expect, it } from 'vitest';
import { listenerFocus, speakerAt, TURN_MIN, TURN_SPAN } from './meetingTalk.ts';

const turns = (id: string, count: number, until = 600) => {
  const out: { who: number; at: number }[] = [];
  for (let t = 0; t < until; t += 0.25) {
    const who = speakerAt(id, count, t);
    if (out.at(-1)?.who !== who) out.push({ who, at: t });
  }
  return out;
};

describe('meeting turns', () => {
  it('passes the floor around, never to the same person twice running', () => {
    for (const count of [2, 3, 4, 5]) {
      const list = turns('evt-help-1', count);
      expect(new Set(list.map((x) => x.who)).size).toBe(count);
      for (const x of list) expect(x.who).toBeGreaterThanOrEqual(0);
      for (const x of list) expect(x.who).toBeLessThan(count);
    }
  });

  it('lets each turn run for several seconds', () => {
    const list = turns('evt-review-9', 3);
    for (let i = 1; i < list.length - 1; i++) {
      const span = (list[i + 1]?.at ?? 0) - (list[i]?.at ?? 0);
      expect(span).toBeGreaterThanOrEqual(TURN_MIN - 0.5);
      expect(span).toBeLessThanOrEqual(TURN_MIN + TURN_SPAN + 0.5);
    }
  });

  it('is the same for everyone in the room', () => {
    expect(speakerAt('evt-1', 3, 42.5)).toBe(speakerAt('evt-1', 3, 42.5));
    expect(speakerAt('solo', 1, 10)).toBe(0);
  });

  it('has listeners look at the speaker, and the speaker at someone else', () => {
    for (let t = 0; t < 120; t += 1.3) {
      const speaker = speakerAt('evt-2', 4, t);
      for (let place = 0; place < 4; place++) {
        const focus = listenerFocus('evt-2', 4, place, t);
        if (place === speaker) expect(focus).not.toBe(place);
        else expect(focus).toBe(speaker);
      }
    }
  });
});
