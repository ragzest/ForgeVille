import { useLayoutEffect, useRef, useState } from 'react';
import { rng } from '../paper-toss/logic.ts';
import { useCanvas2d, type GameProps } from '../useCanvas2d.ts';
import { drawScene, paddleXAt } from './draw.ts';
import { HALF_WIDTH, STEP, WIN_AT, addPoint, covers, hit, inReach, predictX, serve, stepBall, winner, type Rally, type Score, type Side, type StepResult } from './logic.ts';

const PAUSE = 1.1;
const WHY: Record<Extract<StepResult, { kind: 'point' }>['why'], string> = {
  net: 'Into the net',
  out: 'Out',
  missed: 'Missed it',
  double: 'Double bounce',
};

/**
 * Table tennis against a colleague. Move the mouse to place your bat; where
 * the ball meets the bat steers the return, and swinging across hits harder.
 * First to seven, win by two.
 */
export function TableTennisGame({ onFinish, seed }: GameProps) {
  const [random] = useState(() => rng(seed ?? Date.now()));
  const [score, setScore] = useState<Score>({ you: 0, them: 0, server: 'you' });
  const [message, setMessage] = useState('Your serve: click or press Space');
  const scoreRef = useRef(score);
  useLayoutEffect(() => {
    scoreRef.current = score;
  }, [score]);

  const rally = useRef<Rally | null>(null);
  const you = useRef({ x: 0, vx: 0, target: 0 });
  const them = useRef({ x: 0, target: 0, wait: 0 });
  const pause = useRef(0);
  const keys = useRef({ left: false, right: false });
  const viewRef = useRef({ width: 800, height: 500 });
  const over = useRef(false);

  const yourServe = () => {
    if (rally.current || pause.current > 0 || over.current || scoreRef.current.server !== 'you') return;
    const place = Math.max(-1, Math.min(1, you.current.x / HALF_WIDTH + you.current.vx * 0.3));
    rally.current = serve('you', place, 0.25 + random() * 0.2);
    rally.current.ball.x = you.current.x;
    setMessage('');
  };

  const point = (to: Side, why: string) => {
    rally.current = null;
    const next = addPoint(scoreRef.current, to);
    setScore(next);
    pause.current = PAUSE;
    const won = winner(next);
    if (won) {
      over.current = true;
      setMessage(won === 'you' ? `You win ${String(next.you)}–${String(next.them)}!` : `They win ${String(next.them)}–${String(next.you)}`);
      onFinish(next.you);
      return;
    }
    setMessage(`${why} · ${to === 'you' ? 'your point' : 'their point'}${next.server === 'you' ? ' · your serve' : ''}`);
  };

  const canvas = useCanvas2d((ctx, view, time, dt) => {
    viewRef.current = view;
    const me = you.current;
    // Keyboard nudges the bat; the mouse sets it directly.
    if (keys.current.left) me.target -= dt * 2;
    if (keys.current.right) me.target += dt * 2;
    me.target = Math.max(-HALF_WIDTH - 0.4, Math.min(HALF_WIDTH + 0.4, me.target));
    const nx = me.x + (me.target - me.x) * Math.min(1, dt * 18);
    me.vx = me.vx * 0.8 + ((nx - me.x) / Math.max(dt, 1e-3)) * 0.2;
    me.x = nx;

    if (pause.current > 0) {
      pause.current -= dt;
      them.current.wait = 0.6;
    }
    const s = scoreRef.current;
    // Their serve after a moment.
    if (!rally.current && pause.current <= 0 && !over.current && s.server === 'them') {
      them.current.wait -= dt;
      if (them.current.wait <= 0) {
        rally.current = serve('them', random() * 1.6 - 0.8, 0.2 + random() * 0.4);
        rally.current.ball.x = them.current.x;
      }
    }

    const r = rally.current;
    if (r) {
      // Their bat chases where the ball is going, a little less sharply as the rally goes on.
      if (r.hitter === 'you' && r.ball.vz > 0) {
        if (them.current.target === 0 || r.bounces === 0) {
          const slack = 0.04 + r.shots * 0.012 + random() * 0.02;
          them.current.target = predictX(r) + (random() * 2 - 1) * slack * 3;
        }
      } else them.current.target *= 0.98;
      const speed = 1.4;
      const d = them.current.target - them.current.x;
      them.current.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);

      for (let t = 0; t < dt && rally.current; t += STEP) {
        if (inReach(r, 'you') && covers(r, me.x)) {
          const pace = Math.min(1, 0.35 + Math.abs(me.vx) * 0.25);
          rally.current = hit(r, 'you', me.x, pace, Math.max(-1, Math.min(1, me.vx * 0.25)));
          them.current.target = 0;
          break;
        }
        if (inReach(r, 'them') && covers(r, them.current.x)) {
          rally.current = hit(r, 'them', them.current.x, 0.3 + random() * 0.5, random() * 1.8 - 0.9);
          break;
        }
        const result = stepBall(r);
        if (result.kind === 'point') {
          point(result.to, WHY[result.why]);
          break;
        }
      }
    }
    const held = !rally.current && s.server === 'you' && !over.current;
    const ball = rally.current?.ball ?? (held ? { x: me.x, y: 0.3, z: -0.15, vx: 0, vy: 0, vz: 0 } : null);
    drawScene(ctx, view, { ball, you: me.x, them: them.current.x, time });
  });

  // Layout effect: keys work from the first painted frame, not a moment later.
  useLayoutEffect(() => {
    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.current.left = down;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.current.right = down;
      else if (e.code === 'Space') {
        if (down && !e.repeat) yourServe();
      } else return;
      e.preventDefault();
    };
    const onDown = onKey(true);
    const onUp = onKey(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="game-stage">
      <canvas
        ref={canvas}
        className="game-canvas game-canvas-aim"
        data-testid="game-canvas"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          you.current.target = paddleXAt(viewRef.current, e.clientX - rect.left);
        }}
        onPointerDown={yourServe}
      />
      <div className="game-hud" aria-live="polite">
        <span>
          You <strong data-testid="game-score">{score.you}</strong>
        </span>
        <span>
          Them <strong>{score.them}</strong>
        </span>
        <span>First to {WIN_AT}</span>
      </div>
      {message && <p className="game-message">{message}</p>}
    </div>
  );
}

export default TableTennisGame;
