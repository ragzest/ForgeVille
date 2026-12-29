/**
 * Dartboard geometry and scoring, in millimetres from the bull, y up.
 * Kept separate from the game so the office prop can paint the same board.
 */

/** Segment numbers clockwise from the top. */
export const SEGMENTS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;

export const RINGS = {
  bull: 6.35,
  outerBull: 15.9,
  trebleIn: 99,
  trebleOut: 107,
  doubleIn: 162,
  doubleOut: 170,
  /** Edge of the black surround that carries the numbers. */
  board: 225,
} as const;

export interface Hit {
  readonly score: number;
  /** e.g. "T20", "D16", "Bull", "25", "7", "Miss". */
  readonly label: string;
}

/** Segment number under an angle (radians, 0 = up, clockwise). */
export function segmentAt(angle: number): number {
  const turn = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const index = Math.floor((turn + Math.PI / 20) / (Math.PI / 10)) % 20;
  return SEGMENTS[index] ?? 20;
}

/** Score for a dart landing at (x, y) mm from the bull. */
export function scoreAt(x: number, y: number): Hit {
  const r = Math.hypot(x, y);
  if (r <= RINGS.bull) return { score: 50, label: 'Bull' };
  if (r <= RINGS.outerBull) return { score: 25, label: '25' };
  if (r > RINGS.doubleOut) return { score: 0, label: 'Miss' };
  // atan2 with x and y swapped gives 0 at the top, growing clockwise.
  const n = segmentAt(Math.atan2(x, y));
  if (r >= RINGS.doubleIn) return { score: n * 2, label: `D${String(n)}` };
  if (r >= RINGS.trebleIn && r <= RINGS.trebleOut) return { score: n * 3, label: `T${String(n)}` };
  return { score: n, label: String(n) };
}

const BLACK = '#1d1d1b';
const CREAM = '#efe3c2';
const RED = '#c8322c';
const GREEN = '#1f7a45';

/**
 * Paints a board face-on, centred at (cx, cy), `scale` pixels per millimetre.
 * Used by the game every frame and once for the office prop's texture.
 */
export function paintBoard(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number) {
  const ring = (r: number) => r * scale;
  ctx.save();
  ctx.translate(cx, cy);
  // Surround.
  ctx.fillStyle = '#141414';
  ctx.beginPath();
  ctx.arc(0, 0, ring(RINGS.board), 0, Math.PI * 2);
  ctx.fill();
  const wedge = (from: number, to: number, start: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, ring(to), start, start + Math.PI / 10);
    ctx.arc(0, 0, ring(from), start + Math.PI / 10, start, true);
    ctx.closePath();
    ctx.fill();
  };
  for (let i = 0; i < 20; i++) {
    // Canvas angles start at 3 o'clock; segment i is centred i/20 of a turn clockwise from 12.
    const start = -Math.PI / 2 + (i * Math.PI) / 10 - Math.PI / 20;
    const even = i % 2 === 0;
    wedge(RINGS.outerBull, RINGS.doubleIn, start, even ? BLACK : CREAM);
    wedge(RINGS.trebleIn, RINGS.trebleOut, start, even ? RED : GREEN);
    wedge(RINGS.doubleIn, RINGS.doubleOut, start, even ? RED : GREEN);
  }
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.arc(0, 0, ring(RINGS.outerBull), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(0, 0, ring(RINGS.bull), 0, Math.PI * 2);
  ctx.fill();
  // Wire spider.
  ctx.strokeStyle = 'rgba(210,210,210,0.7)';
  ctx.lineWidth = Math.max(0.6, scale * 1.1);
  for (const r of [RINGS.outerBull, RINGS.trebleIn, RINGS.trebleOut, RINGS.doubleIn, RINGS.doubleOut]) {
    ctx.beginPath();
    ctx.arc(0, 0, ring(r), 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 10 - Math.PI / 20;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * ring(RINGS.outerBull), Math.sin(a) * ring(RINGS.outerBull));
    ctx.lineTo(Math.cos(a) * ring(RINGS.doubleOut), Math.sin(a) * ring(RINGS.doubleOut));
    ctx.stroke();
  }
  // Numbers.
  ctx.fillStyle = '#f4f1ea';
  ctx.font = `600 ${String(Math.round(ring(26)))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  SEGMENTS.forEach((n, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 10;
    ctx.fillText(String(n), Math.cos(a) * ring(197), Math.sin(a) * ring(197));
  });
  ctx.restore();
}
