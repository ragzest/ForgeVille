import { useEffect, useLayoutEffect, useRef } from 'react';

/** What every mini-game gets from the game panel. */
export interface GameProps {
  /** Called once with the final score when a game ends. */
  readonly onFinish: (score: number) => void;
  /** Fixed seed for tests; random otherwise. */
  readonly seed?: number;
}

export interface CanvasView {
  readonly width: number;
  readonly height: number;
}

/**
 * Runs `paint` every animation frame on a crisp, resized 2D canvas. The paint
 * function is read through a ref, so it can close over fresh state without
 * restarting the loop.
 */
export function useCanvas2d(paint: (ctx: CanvasRenderingContext2D, view: CanvasView, time: number, dt: number) => void) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const painter = useRef(paint);
  useLayoutEffect(() => {
    painter.current = paint;
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let frame = 0;
    let last = performance.now();
    const start = last;
    const loop = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || 800;
      const height = canvas.clientHeight || 500;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Generous cap: a slow machine skips ahead instead of playing in slow motion.
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      painter.current(ctx, { width, height }, (now - start) / 1000, dt);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); };
  }, []);

  return ref;
}
