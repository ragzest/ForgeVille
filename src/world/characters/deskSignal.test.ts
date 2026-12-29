import { describe, expect, it } from 'vitest';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { characterModels } from './models.ts';
import { PULSE_SECONDS, signalFor, signalLevel } from './deskSignal.ts';

describe('desk status light', () => {
  it('follows derived presence: red when blocked, amber while waiting for review, dark otherwise', () => {
    const blocked = characterModels(buildScenario('agent-blocked'), false);
    const state = (id: string) => signalFor(blocked.find((m) => m.agentId === id)?.look.tone ?? 'none');
    expect(state('agent-chen')).toBe('blocked');
    expect(state('agent-ada')).toBe('off');
    const review = characterModels(buildScenario('review-and-qa-pass'), false);
    expect(signalFor(review.find((m) => m.agentId === 'agent-ada')?.look.tone ?? 'none')).toBe('waiting');
    // Nobody is blocked in the opening scenario, so every light is dark or amber.
    expect(characterModels(buildScenario('feature-in-progress'), false).map((m) => signalFor(m.look.tone))).not.toContain('blocked');
  });

  it('pulses slowly only when blocked, and holds still under reduced motion', () => {
    const levels = Array.from({ length: 24 }, (_, i) => signalLevel('blocked', (i / 24) * PULSE_SECONDS, false));
    expect(Math.min(...levels)).toBeGreaterThan(0.5);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.3);
    expect(signalLevel('blocked', 1.3, true)).toBe(1);
    expect(signalLevel('waiting', 0.7, false)).toBe(1);
    expect(signalLevel('off', 0.7, false)).toBe(0);
  });
});
