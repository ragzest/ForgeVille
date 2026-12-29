import { describe, expect, it } from 'vitest';
import { bestScore, recordScore } from './scores.ts';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => { data.clear(); },
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => data.delete(k),
    setItem: (k, v) => data.set(k, v),
  };
}

describe('game scores', () => {
  it('keeps the best score per game', () => {
    const s = memory();
    expect(bestScore('game:paper-toss', s)).toBe(0);
    expect(recordScore('game:paper-toss', 5, s)).toBe(true);
    expect(recordScore('game:paper-toss', 3, s)).toBe(false);
    expect(bestScore('game:paper-toss', s)).toBe(5);
  });

  it('ignores a broken store', () => {
    const s = memory();
    s.setItem('forgeville.games.best', '{oops');
    expect(bestScore('game:paper-toss', s)).toBe(0);
  });
});
