import { useLayoutEffect, useRef, useState } from 'react';
import { rng } from '../paper-toss/logic.ts';
import { useCanvas2d, type GameProps } from '../useCanvas2d.ts';
import { drawScene, toBoard } from './draw.ts';
import { DARTS_PER_ROUND, NEW_DARTS, ROUNDS, callOut, land, roundScore, steadiness, sway, throwDart, type DartsState, type Point } from './logic.ts';

const FLIGHT_SECONDS = 0.22;

/**
 * Darts. Point at the board, hold the mouse button (or Space) to steady your
 * hand, and let go to throw. Eight rounds of three darts.
 */
export function DartsGame({ onFinish, seed }: GameProps) {
  const [random] = useState(() => rng(seed ?? Date.now()));
  const [state, setState] = useState<DartsState>(NEW_DARTS);
  const [history, setHistory] = useState<number[]>([]);
  const [message, setMessage] = useState('Hold to steady, release to throw');
  const stateRef = useRef(state);
  const historyRef = useRef(history);
  useLayoutEffect(() => {
    stateRef.current = state;
    historyRef.current = history;
  }, [state, history]);

  const target = useRef<Point>({ x: 0, y: 60 });
  const held = useRef<number | null>(null);
  const aimNow = useRef<Point>({ x: 0, y: 0 });
  const flying = useRef<{ at: Point; t: number } | null>(null);
  const clock = useRef(0);
  const viewRef = useRef({ width: 800, height: 500 });

  const release = () => {
    if (held.current === null || flying.current || stateRef.current.over) {
      held.current = null;
      return;
    }
    held.current = null;
    flying.current = { at: land(aimNow.current, random), t: 0 };
  };

  const stick = (at: Point) => {
    const next = throwDart(stateRef.current, at);
    const hit = next.darts[next.darts.length - 1]?.hit;
    const done = next.darts.length === DARTS_PER_ROUND;
    const nextHistory = done ? [...historyRef.current, roundScore(next)] : historyRef.current;
    setState(next);
    setHistory(nextHistory);
    setMessage(done ? `${hit?.label ?? ''} · Round ${String(next.round)}: ${callOut(next) ?? ''}` : (hit?.label ?? ''));
    if (next.over) onFinish(next.total);
  };

  const canvas = useCanvas2d((ctx, view, _time, dt) => {
    clock.current += dt;
    const steady = held.current === null ? 0 : steadiness(clock.current - held.current);
    const wobble = sway(clock.current, steady);
    aimNow.current = { x: target.current.x + wobble.x, y: target.current.y + wobble.y };
    const f = flying.current;
    if (f) {
      f.t += dt / FLIGHT_SECONDS;
      if (f.t >= 1) {
        flying.current = null;
        stick(f.at);
      }
    }
    drawScene(ctx, view, {
      state: stateRef.current,
      history: historyRef.current,
      aim: f || stateRef.current.over ? null : aimNow.current,
      flying: f ? { at: f.at, t: Math.min(1, f.t) } : null,
    });
    viewRef.current = view;
  });

  // Layout effect: keys work from the first painted frame, not a moment later.
  useLayoutEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const step = 8;
      const t = target.current;
      if (e.code === 'ArrowLeft') target.current = { x: t.x - step, y: t.y };
      else if (e.code === 'ArrowRight') target.current = { x: t.x + step, y: t.y };
      else if (e.code === 'ArrowUp') target.current = { x: t.x, y: t.y + step };
      else if (e.code === 'ArrowDown') target.current = { x: t.x, y: t.y - step };
      else if (e.code === 'Space') {
        if (!e.repeat && held.current === null) held.current = clock.current;
      } else return;
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        release();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pointAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    target.current = toBoard(viewRef.current, e.clientX - rect.left, e.clientY - rect.top);
  };

  const shown = state.darts.length === DARTS_PER_ROUND ? (state.over ? ROUNDS : state.round + 1) : state.round;
  return (
    <div className="game-stage">
      <canvas
        ref={canvas}
        className="game-canvas game-canvas-aim"
        data-testid="game-canvas"
        onPointerMove={pointAt}
        onPointerDown={(e) => {
          pointAt(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current ??= clock.current;
        }}
        onPointerUp={release}
        onPointerCancel={() => {
          held.current = null;
        }}
      />
      <div className="game-hud" aria-live="polite">
        <span>
          Score <strong data-testid="game-score">{state.total}</strong>
        </span>
        <span>
          Round <strong>{Math.min(shown, ROUNDS)}</strong>/{ROUNDS}
        </span>
        <span>Darts {state.darts.length === DARTS_PER_ROUND ? DARTS_PER_ROUND : DARTS_PER_ROUND - state.darts.length}</span>
      </div>
      {message && <p className="game-message">{message}</p>}
    </div>
  );
}

export default DartsGame;
