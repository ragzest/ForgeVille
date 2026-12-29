import { useLayoutEffect, useRef, useState } from 'react';
import { useCanvas2d, type GameProps } from '../useCanvas2d.ts';
import { drawScene } from './draw.ts';
import { STEP, THROWS, afterThrow, newGame, outcomeText, rng, simulate, type Flight, type GameState, type Outcome } from './logic.ts';

/** Seconds of flight shown as dots while aiming: a hint, not the whole arc. */
const GUIDE_SECONDS = 0.16;

/**
 * Paper toss. Drag up from the bottom of the view and let go to throw, or aim
 * with the arrow keys and hold Space to charge. Ten sheets per game.
 */
export function PaperTossGame({ onFinish, seed }: GameProps) {
  const [random] = useState(() => rng(seed ?? Date.now()));
  const [game, setGame] = useState<GameState>(() => newGame(random));
  const [message, setMessage] = useState<string>('Drag up and release, or hold Space');
  const aim = useRef({ aim: 0, power: 0, charging: false, dir: 1 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const flight = useRef<{ flight: Flight; t: number } | null>(null);
  const gameRef = useRef(game);
  useLayoutEffect(() => {
    gameRef.current = game;
  }, [game]);

  const throwNow = () => {
    if (flight.current || gameRef.current.throwsLeft <= 0) return;
    flight.current = { flight: simulate(gameRef.current.setup, aim.current.aim, aim.current.power), t: 0 };
    aim.current.charging = false;
    setMessage('');
  };

  const land = (outcome: Outcome) => {
    const next = afterThrow(gameRef.current, outcome, random);
    setGame(next);
    setMessage(outcomeText(outcome, next.streak));
    aim.current.power = 0;
    if (next.throwsLeft <= 0) onFinish(next.score);
  };

  const canvas = useCanvas2d((ctx, view, time, dt) => {
    const state = gameRef.current;
    const a = aim.current;
    if (a.charging) {
      a.power += a.dir * dt * 0.9;
      if (a.power >= 1) [a.power, a.dir] = [1, -1];
      if (a.power <= 0) [a.power, a.dir] = [0, 1];
    }
    let ball = null;
    const f = flight.current;
    if (f) {
      f.t += dt;
      const i = Math.floor(f.t / STEP);
      const path = f.flight.path;
      ball = path[Math.min(i, path.length - 1)] ?? null;
      // Linger a moment on the landing before the next sheet.
      if (i >= path.length + 40) {
        flight.current = null;
        land(f.flight.outcome);
      }
    }
    const aiming = !f && (a.charging || drag.current !== null || a.aim !== 0);
    const guide = aiming && a.power > 0 ? simulate(state.setup, a.aim, a.power).path.filter((_, i) => i % 3 === 0).slice(0, Math.round(GUIDE_SECONDS / STEP / 3)) : [];
    drawScene(ctx, view, { setup: state.setup, ball, guide, time });
    // Power meter on the right edge.
    if (!f) {
      const h = view.height * 0.4;
      const x = view.width - 34;
      const y = view.height * 0.5;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x, y, 14, h);
      const grad = ctx.createLinearGradient(0, y + h, 0, y);
      grad.addColorStop(0, '#5cc46b');
      grad.addColorStop(0.6, '#f2c14e');
      grad.addColorStop(1, '#e0594b');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y + h * (1 - a.power), 14, h * a.power);
    }
  });

  // Layout effect: keys work from the first painted frame, not a moment later.
  useLayoutEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') aim.current.aim = Math.max(-1, aim.current.aim - 0.05);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') aim.current.aim = Math.min(1, aim.current.aim + 0.05);
      else if (e.code === 'Space') {
        if (!e.repeat && !flight.current) Object.assign(aim.current, { charging: true, power: 0, dir: 1 });
      } else return;
      e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && aim.current.charging) {
        e.preventDefault();
        throwNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
     
  }, []);

  const fromDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = drag.current;
    if (!start) return;
    const rect = e.currentTarget.getBoundingClientRect();
    aim.current.aim = Math.max(-1, Math.min(1, (e.clientX - start.x) / (rect.width * 0.3)));
    aim.current.power = Math.max(0, Math.min(1, (start.y - e.clientY) / (rect.height * 0.55)));
  };

  return (
    <div className="game-stage">
      <canvas
        ref={canvas}
        className="game-canvas"
        data-testid="game-canvas"
        onPointerDown={(e) => {
          if (flight.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY };
          aim.current.power = 0;
        }}
        onPointerMove={fromDrag}
        onPointerUp={(e) => {
          fromDrag(e);
          drag.current = null;
          if (aim.current.power > 0.02) throwNow();
        }}
      />
      <div className="game-hud" aria-live="polite">
        <span>
          Score <strong data-testid="game-score">{game.score}</strong>
        </span>
        <span>
          Paper <strong>{game.throwsLeft}</strong>/{THROWS}
        </span>
        <span>Bin {game.setup.distance.toFixed(1)} m</span>
        <span>
          Fan {game.setup.wind === 0 ? 'off' : `${game.setup.wind > 0 ? '→' : '←'} ${Math.abs(game.setup.wind).toFixed(1)}`}
        </span>
      </div>
      {message && <p className="game-message">{message}</p>}
    </div>
  );
}

export default PaperTossGame;
