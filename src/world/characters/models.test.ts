import { describe, expect, it } from 'vitest';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { createWorkflowStore } from '../../store/workflowStore.ts';
import { floorSnapshot } from '../building.ts';
import { characterModels } from './models.ts';

const byName = (models: ReturnType<typeof characterModels>) => Object.fromEntries(models.map((m) => [m.name, m.look]));

describe('characterModels', () => {
  it('gives every agent on the floor a character at their desk', () => {
    const floor = floorSnapshot(buildScenario('feature-in-progress'), 'workshop');
    const models = characterModels(floor, false);
    expect(models.map((m) => m.agentId)).toEqual(floor.agents.map((a) => a.id));
    expect(new Set(models.map((m) => m.accessory)).size).toBe(models.length);
  });

  it('poses the blocked scenario differently from the implementing scenario', () => {
    const implementing = byName(characterModels(buildScenario('feature-in-progress'), false));
    const blocked = byName(characterModels(buildScenario('agent-blocked'), false));

    expect(implementing.Chen).toMatchObject({ pose: 'typing', mark: 'none' });
    expect(blocked.Chen).toMatchObject({ pose: 'slumped', mark: 'stop-sign', label: 'Blocked' });
    expect(blocked.Bruno?.pose).toBe('typing');
  });

  it('shows review states and the celebration hint', () => {
    const review = byName(characterModels(buildScenario('review-and-qa-pass'), false));
    expect(review.Ada).toMatchObject({ pose: 'arms-crossed', mark: 'hourglass' });
    expect(review.Fern).toMatchObject({ pose: 'reading', mark: 'magnifier' });

    const merged = byName(characterModels(buildScenario('successful-merge'), false));
    expect(merged.Ada).toMatchObject({ pose: 'cheering', mark: 'star' });
    expect(merged.Fern?.pose).toBe('leaning-back');
  });

  it('follows the store when the scenario changes, without touching it', () => {
    const store = createWorkflowStore();
    const before = store.getState().snapshot;
    expect(byName(characterModels(before, false)).Chen?.pose).toBe('typing');

    store.getState().loadScenario('agent-blocked');
    const after = store.getState().snapshot;
    expect(byName(characterModels(after, false)).Chen?.pose).toBe('slumped');
    expect(store.getState().snapshot).toBe(after);
  });

  it('uses static poses with reduced motion', () => {
    for (const m of characterModels(buildScenario('successful-merge'), true)) expect(m.look.motion).toBe('none');
  });
});

describe('ambient life', () => {
  it('gives idle agents an errand and keeps everyone else at their desk', () => {
    const snapshot = buildScenario('successful-merge');
    const models = characterModels(snapshot, false);
    const fern = models.find((m) => m.name === 'Fern');
    expect(fern?.look.pose).toBe('leaning-back');
    expect(fern?.errand).not.toBeNull();
    for (const m of models) {
      if (m.look.pose !== 'leaning-back') expect(m.errand, m.name).toBeNull();
    }
    expect(models.find((m) => m.name === 'Ada')?.errand).toBeNull();
  });

  it('gives each phone booth to one idle agent, so callers never share a booth', async () => {
    const { PHONE_BOOTHS, phoneBooth } = await import('./errands.ts');
    const floor = floorSnapshot(buildScenario('feature-in-progress'), 'workshop');
    const idle = characterModels(floor, false).filter((m) => m.errand);
    expect(idle.length).toBeGreaterThan(0);
    // Whichever of them is on a call, the first idle agents each have a booth of their own.
    const booths = idle.map((_, n) => phoneBooth(n)?.booth.id ?? null);
    expect(booths.slice(0, PHONE_BOOTHS.length).filter(Boolean)).toHaveLength(Math.min(idle.length, PHONE_BOOTHS.length));
    expect(new Set(booths.filter(Boolean)).size).toBe(booths.filter(Boolean).length);
    for (const m of idle) {
      if (m.errand?.kind !== 'phone') continue;
      const last = m.errand.path[m.errand.path.length - 1];
      const n = idle.indexOf(m);
      const call = phoneBooth(n);
      if (call) expect(last).toEqual(call.spot);
    }
  });

  it('seeds errands from the scenario clock, so the same snapshot plans the same errands', () => {
    const snapshot = buildScenario('successful-merge');
    expect(characterModels(snapshot, false).map((m) => m.errand)).toEqual(characterModels(snapshot, false).map((m) => m.errand));
  });

  it("plays confetti at the merge author's desk only", () => {
    const models = characterModels(buildScenario('successful-merge'), false);
    expect(models.find((m) => m.name === 'Ada')?.confetti).toMatch(/.+/);
    for (const m of models) if (m.name !== 'Ada') expect(m.confetti, m.name).toBeNull();
    expect(characterModels(buildScenario('agent-blocked'), false).every((m) => m.confetti === null)).toBe(true);
  });

  it('turns errands, confetti, and sighs off with reduced motion', () => {
    for (const id of ['successful-merge', 'agent-blocked'] as const) {
      for (const m of characterModels(buildScenario(id), true)) {
        expect(m.errand).toBeNull();
        expect(m.confetti).toBeNull();
        expect(m.look.motion).toBe('none');
      }
    }
  });

  it('tells each meeting attendee their place and where everyone sits', () => {
    const inRoom = characterModels(buildScenario('agent-blocked'), false).filter((m) => m.meeting);
    expect(inRoom.length).toBeGreaterThanOrEqual(2);
    for (const m of inRoom) {
      const meeting = m.meeting;
      if (!meeting) continue;
      expect(meeting.table).toHaveLength(inRoom.length);
      expect(meeting.table[meeting.place]).toEqual(meeting.seat.position);
    }
    expect(new Set(inRoom.map((m) => m.meeting?.place)).size).toBe(inRoom.length);
  });

  it('makes blocked agents sigh and working agents type', () => {
    const blocked = byName(characterModels(buildScenario('agent-blocked'), false));
    expect(blocked.Chen?.motion).toBe('sigh');
    expect(blocked.Bruno?.motion).toBe('typing');
  });
});
