import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { interactionStore, useInteraction } from '../store/interaction.ts';
import { gameSpot, type GameId } from './catalog.ts';
import { bestScore, recordScore } from './scores.ts';
import type { GameProps } from './useCanvas2d.ts';
import './games.css';

/** Each game is its own chunk, fetched the first time someone plays it. */
const GAMES: Record<GameId, React.LazyExoticComponent<ComponentType<GameProps>>> = {
  'game:paper-toss': lazy(() => import('./paper-toss/PaperTossGame.tsx')),
  'game:darts': lazy(() => import('./darts/DartsGame.tsx')),
  'game:table-tennis': lazy(() => import('./table-tennis/TableTennisGame.tsx')),
};

type Phase = { kind: 'ready' } | { kind: 'playing'; round: number } | { kind: 'over'; score: number; record: boolean };

/** Fixed seed from `?seed=` for repeatable screenshots and tests. */
function seedProp(): { seed?: number } {
  const raw = new URLSearchParams(window.location.search).get('seed');
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) ? { seed: n } : {};
}

/**
 * A mini-game opened from the office. Walking pauses while it is open (the
 * same pause a desk terminal uses), and Escape or × returns to the office.
 */
export function GamePanel({ id }: { id: GameId }) {
  const spot = gameSpot(id);
  const close = useInteraction((s) => s.close);
  const [phase, setPhase] = useState<Phase>({ kind: 'ready' });
  const [best, setBest] = useState(() => bestScore(id));
  const Game = GAMES[id];

  useEffect(() => {
    // Pause walking and free the mouse while playing.
    interactionStore.getState().showTerminal(true);
    return () => { interactionStore.getState().showTerminal(false); };
  }, []);

  const start = () => { setPhase((p) => ({ kind: 'playing', round: p.kind === 'playing' ? p.round + 1 : Date.now() })); };

  return (
    <section className="game-panel" role="dialog" aria-modal="false" aria-labelledby="game-panel-title" data-game={id}>
      <header className="game-header">
        <h2 id="game-panel-title">{spot.label}</h2>
        <span className="game-best">Best {best}</span>
        <button type="button" className="panel-close" onClick={close} aria-label="Close panel">
          ×
        </button>
      </header>
      {phase.kind === 'playing' ? (
        <Suspense fallback={<p className="game-loading">Loading…</p>}>
          <Game
            key={phase.round}
            {...seedProp()}
            onFinish={(score) => {
              const record = recordScore(id, score);
              if (record) setBest(score);
              // Leave the last throw on screen for a beat.
              window.setTimeout(() => { setPhase({ kind: 'over', score, record }); }, 900);
            }}
          />
        </Suspense>
      ) : (
        <div className="game-card">
          {phase.kind === 'over' ? (
            <>
              <p className="game-final">
                Score <strong data-testid="game-final">{phase.score}</strong>
              </p>
              {phase.record && <p className="game-record">New best!</p>}
            </>
          ) : (
            <p>{spot.blurb}</p>
          )}
          <button type="button" className="game-play" onClick={start} autoFocus>
            {phase.kind === 'over' ? 'Play again' : 'Play'}
          </button>
          <p className="panel-note">
            Press <kbd>Esc</kbd> to get back to work.
          </p>
        </div>
      )}
    </section>
  );
}

export default GamePanel;
