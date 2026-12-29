import concrete from '../../world/textures/concrete_albedo.webp';
import oak from '../../world/textures/oak-veneer_albedo.webp';
import { createBackdrop, loadedImage, texturedRect } from '../photo.ts';
import { RINGS, paintBoard } from './board.ts';

loadedImage(oak);
loadedImage(concrete);
import { DARTS_PER_ROUND, type DartsState, type Point } from './logic.ts';

export interface View {
  readonly width: number;
  readonly height: number;
}

/** Board centre and pixels per millimetre for a view. */
export function boardLayout(view: View) {
  const scale = (view.height * 0.36) / RINGS.board;
  return { cx: view.width / 2, cy: view.height * 0.5, scale };
}

export function toScreen(view: View, p: Point) {
  const { cx, cy, scale } = boardLayout(view);
  return { x: cx + p.x * scale, y: cy - p.y * scale };
}

export function toBoard(view: View, x: number, y: number): Point {
  const { cx, cy, scale } = boardLayout(view);
  return { x: (x - cx) / scale, y: (cy - y) / scale };
}

function drawWall(ctx: CanvasRenderingContext2D, view: View) {
  const { width: w, height: h } = view;
  // Painted wall above a wooden dado rail.
  const paint = ctx.createLinearGradient(0, 0, 0, h);
  paint.addColorStop(0, '#2f4a43');
  paint.addColorStop(1, '#263c36');
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, w, h);
  const plaster = loadedImage(concrete);
  if (plaster) {
    texturedRect(ctx, plaster, 0, 0, w, h * 0.86, 420, '#2f4a43');
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, h * 0.86);
    ctx.globalAlpha = 1;
  }
  const rail = h * 0.86;
  ctx.fillStyle = '#5b3d27';
  ctx.fillRect(0, rail, w, h - rail);
  ctx.fillStyle = '#7a5434';
  ctx.fillRect(0, rail, w, 6);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < w; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, rail + 8);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
}

function drawCabinet(ctx: CanvasRenderingContext2D, view: View, state: DartsState, history: readonly number[]) {
  const { cx, cy, scale } = boardLayout(view);
  const half = RINGS.board * scale * 1.18;
  // Shadow, then the wooden box behind the board.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(cx - half + 10, cy - half + 14, half * 2, half * 2);
  const wood = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
  wood.addColorStop(0, '#4a2e1b');
  wood.addColorStop(0.5, '#6b4329');
  wood.addColorStop(1, '#4a2e1b');
  ctx.fillStyle = wood;
  ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
  const veneer = loadedImage(oak);
  if (veneer) texturedRect(ctx, veneer, cx - half, cy - half, half * 2, half * 2, half * 1.6, '#7a4d2f');
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(cx - half + 10, cy - half + 10, half * 2 - 20, half * 2 - 20);

  // Open doors: a chalkboard on the left, dart silhouettes on the right.
  const doorW = half * 0.95;
  for (const side of [-1, 1] as const) {
    const x0 = side < 0 ? cx - half - doorW : cx + half;
    ctx.fillStyle = wood;
    ctx.fillRect(x0, cy - half, doorW, half * 2);
    if (veneer) texturedRect(ctx, veneer, x0, cy - half, doorW, half * 2, half * 1.6, '#7a4d2f');
    ctx.fillStyle = side < 0 ? '#1f2422' : '#2a1a10';
    ctx.fillRect(x0 + 10, cy - half + 10, doorW - 20, half * 2 - 20);
  }
  // Chalk scores.
  const left = cx - half - doorW + 22;
  ctx.fillStyle = 'rgba(240,240,230,0.88)';
  ctx.font = `600 ${String(Math.round(half * 0.075))}px "Segoe Print", "Comic Sans MS", cursive`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('COUNT-UP', left, cy - half + 22);
  const line = half * 0.105;
  history.forEach((score, i) => {
    ctx.fillText(`${String(i + 1)}.  ${String(score)}`, left, cy - half + 22 + line * (i + 1.4));
  });
  ctx.fillText(`= ${String(state.total)}`, left, cy + half - line * 1.6);
  // Spare darts on the right door, one per dart left this round.
  const spare = state.darts.length >= DARTS_PER_ROUND ? DARTS_PER_ROUND : DARTS_PER_ROUND - state.darts.length;
  for (let i = 0; i < spare; i++) {
    const x = cx + half + doorW * (0.3 + i * 0.2);
    drawDartSide(ctx, x, cy - half * 0.5, half * 0.9);
  }
}

/** A dart hanging point-down on the cabinet door. */
function drawDartSide(ctx: CanvasRenderingContext2D, x: number, top: number, length: number) {
  ctx.fillStyle = '#c94b3a';
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x - length * 0.07, top + length * 0.18);
  ctx.lineTo(x + length * 0.07, top + length * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(x - 2, top + length * 0.15, 4, length * 0.3);
  ctx.fillStyle = '#9a9aa0';
  ctx.fillRect(x - 5, top + length * 0.45, 10, length * 0.25);
  ctx.fillStyle = '#bbb';
  ctx.fillRect(x - 1, top + length * 0.7, 2, length * 0.2);
}

/** A dart stuck in the board, seen from the oche: the flight towards the viewer. */
export function drawStuckDart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, tilt: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  // Shadow on the board.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.6, size * 0.55, size * 0.18, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // Barrel coming out of the board.
  ctx.strokeStyle = '#c9c9cf';
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.35, -size * 0.45);
  ctx.stroke();
  // Flights in a cross.
  ctx.fillStyle = 'rgba(214,72,55,0.95)';
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(size * 0.45, -size * 0.6);
    ctx.rotate((i * Math.PI) / 2 + 0.6);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.42, -size * 0.12);
    ctx.lineTo(size * 0.42, size * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export interface Frame {
  readonly state: DartsState;
  readonly history: readonly number[];
  readonly aim: Point | null;
  /** A dart in the air: where it lands and how far through the flight (0..1). */
  readonly flying: { readonly at: Point; readonly t: number } | null;
}

/** The wall never changes, so it is painted once per size. */
const backdrop = createBackdrop((ctx, width, height) => {
  drawWall(ctx, { width, height });
});

export function drawScene(ctx: CanvasRenderingContext2D, view: View, frame: Frame) {
  backdrop(ctx, view.width, view.height, loadedImage(concrete) ? 'plaster' : '');
  drawCabinet(ctx, view, frame.state, frame.history);
  const { cx, cy, scale } = boardLayout(view);
  paintBoard(ctx, cx, cy, scale);
  // Spotlight from above.
  const r = RINGS.board * scale * 2.2;
  const light = ctx.createRadialGradient(cx, cy - r * 0.3, 0, cx, cy, r);
  light.addColorStop(0, 'rgba(255,240,200,0.12)');
  light.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, view.width, view.height);

  const size = 34 * (view.height / 720);
  const round = frame.state.darts.length >= DARTS_PER_ROUND && frame.flying ? [] : frame.state.darts;
  round.forEach((d, i) => {
    const s = toScreen(view, d.at);
    drawStuckDart(ctx, s.x, s.y, size, -0.2 + i * 0.15);
  });
  if (frame.flying) {
    // Grows from the hand to the board: large and low at first, then sticks.
    const t = frame.flying.t;
    const s = toScreen(view, frame.flying.at);
    const x = s.x + (1 - t) * view.width * 0.12;
    const y = s.y + (1 - t) * view.height * 0.45 - Math.sin(t * Math.PI) * view.height * 0.08;
    drawStuckDart(ctx, x, y, size * (1 + (1 - t) * 3), -0.2);
  }
  if (frame.aim) {
    const s = toScreen(view, frame.aim);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 10, 0, Math.PI * 2);
    ctx.moveTo(s.x - 18, s.y);
    ctx.lineTo(s.x - 5, s.y);
    ctx.moveTo(s.x + 5, s.y);
    ctx.lineTo(s.x + 18, s.y);
    ctx.moveTo(s.x, s.y - 18);
    ctx.lineTo(s.x, s.y - 5);
    ctx.moveTo(s.x, s.y + 5);
    ctx.lineTo(s.x, s.y + 18);
    ctx.stroke();
  }
}
