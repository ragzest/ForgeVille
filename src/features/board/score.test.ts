import { describe, expect, it } from 'vitest';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { createWorkflowStore } from '../../store/workflowStore.ts';
import { MAX_STREAK, createBoardGame, scoreMove, watchShips } from './score.ts';

describe('board game scoring', () => {
  it('scores forward progress, shipping, and unblocking', () => {
    expect(scoreMove('backlog', 'ready')).toMatchObject({ points: 10, shipped: false });
    expect(scoreMove('ready', 'in_review')).toMatchObject({ points: 20, cheer: 'Big push!' });
    expect(scoreMove('blocked', 'in_progress')).toMatchObject({ points: 25, cheer: 'Unblocked!' });
    expect(scoreMove('in_progress', 'blocked').points).toBe(0);
    expect(scoreMove('in_review', 'ready')).toMatchObject({ points: 0, cheer: 'Moved back' });
  });

  it('builds a streak on scoring moves, caps it, and breaks it on a refusal', () => {
    const game = createBoardGame();
    const { play } = game.getState();
    play('backlog', 'ready', { ok: true });
    expect(game.getState()).toMatchObject({ score: 10, streak: 2 });
    play('ready', 'in_progress', { ok: true });
    expect(game.getState()).toMatchObject({ score: 30, streak: 3 });
    expect(game.getState().last?.text).toBe('Nice move ×2 streak');
    play('in_progress', 'in_review', { ok: true });
    expect(game.getState()).toMatchObject({ score: 60, streak: MAX_STREAK });
    play('in_review', 'merged', { ok: false, reason: 'Checks have not passed.' });
    expect(game.getState()).toMatchObject({ score: 60, streak: 1, last: { ok: false, text: 'Checks have not passed.' } });
  });

  it('counts shipped tasks and resets', () => {
    const game = createBoardGame();
    game.getState().ship();
    expect(game.getState()).toMatchObject({ shipped: 1, score: 50, streak: 2, last: { shipped: true, points: 50, text: 'Shipped!' } });
    game.getState().reset();
    expect(game.getState()).toMatchObject({ score: 0, streak: 1, shipped: 0, last: null, celebrated: null });
  });
});

describe('watching for merges', () => {
  it('ships when a command merges a task, but not when a scenario loads', () => {
    const store = createWorkflowStore();
    const game = createBoardGame();
    const stop = watchShips(store, game);
    const merged = buildScenario('agent-blocked');
    store.getState().loadScenario('agent-blocked');
    expect(game.getState().shipped).toBe(0);
    // A successful command that merges one more task.
    const task = merged.tasks.find((t) => t.column !== 'merged');
    if (!task) throw new Error('fixture');
    const next = { ...merged, tasks: merged.tasks.map((t) => (t.id === task.id ? { ...t, column: 'merged' as const } : t)) };
    store.setState({ snapshot: next, lastResult: { ok: true, snapshot: next } });
    expect(game.getState()).toMatchObject({ shipped: 1, score: 50 });
    stop();
  });
});
