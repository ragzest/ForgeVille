import concrete from '../../world/textures/concrete_albedo.webp';
import woodFloor from '../../world/textures/wood-floor_albedo.webp';
import { createBackdrop, loadedImage, texturedPlane, texturedRect } from '../photo.ts';
import { paintGlazing } from '../scenery.ts';
import { HALF_WIDTH, LENGTH, NET, PADDLE_HALF, REACH_Z, type Ball } from './logic.ts';

/**
 * The table tennis scene on a 2D canvas: you stand behind your end, the table
 * runs away from you, and a colleague plays from the far end.
 * Table coordinates: y = 0 is the playing surface; the floor is 0.76 m below.
 */

const FLOOR_Y = -0.76;
const CAMERA = { x: 0, y: 0.5, z: -1.15, pitch: 0.2, fov: (58 * Math.PI) / 180 };
const COS = Math.cos(CAMERA.pitch);
const SIN = Math.sin(CAMERA.pitch);
const FAR_WALL = 7.5;

loadedImage(woodFloor);
loadedImage(concrete);

export interface View {
  readonly width: number;
  readonly height: number;
}

interface P3 {
  x: number;
  y: number;
  z: number;
}

export function project(view: View, p: P3) {
  const dx = p.x - CAMERA.x;
  const dy = p.y - CAMERA.y;
  const dz = p.z - CAMERA.z;
  const depth = Math.max(0.05, dz * COS - dy * SIN);
  const up = dy * COS + dz * SIN;
  const focal = view.height / 2 / Math.tan(CAMERA.fov / 2);
  return { x: view.width / 2 + (focal * dx) / depth, y: view.height / 2 - (focal * up) / depth, scale: focal / depth };
}

/** Table x under a screen x, at your paddle's depth. */
export function paddleXAt(view: View, screenX: number): number {
  const s = project(view, { x: 0, y: 0.15, z: -REACH_Z });
  return (screenX - s.x) / s.scale;
}

function quad(ctx: CanvasRenderingContext2D, view: View, pts: P3[], fill: string | CanvasGradient) {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const s = project(view, p);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, view: View, a: P3, b: P3) {
  const sa = project(view, a);
  const sb = project(view, b);
  ctx.beginPath();
  ctx.moveTo(sa.x, sa.y);
  ctx.lineTo(sb.x, sb.y);
  ctx.stroke();
}

function drawRoom(ctx: CanvasRenderingContext2D, view: View) {
  const top = project(view, { x: 0, y: 2.2, z: FAR_WALL });
  const foot = project(view, { x: 0, y: FLOOR_Y, z: FAR_WALL });
  ctx.fillStyle = '#e9e7e1';
  ctx.fillRect(0, 0, view.width, Math.max(0, top.y));
  const wall = ctx.createLinearGradient(0, top.y, 0, foot.y);
  wall.addColorStop(0, '#d6d2c9');
  wall.addColorStop(1, '#c4beb2');
  ctx.fillStyle = wall;
  ctx.fillRect(0, top.y, view.width, foot.y - top.y + 1);
  const plaster = loadedImage(concrete);
  if (plaster) {
    texturedRect(ctx, plaster, 0, top.y, view.width, foot.y - top.y + 1, 420, '#dcd8cf');
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = wall;
    ctx.fillRect(0, top.y, view.width, foot.y - top.y + 1);
    ctx.globalAlpha = 1;
  }
  paintGlazing(ctx, (p) => project(view, p), { x0: -6, x1: 6, z: FAR_WALL, bottom: FLOOR_Y + 0.12, top: 2.1 });
  // Floor: a grey sports vinyl under the table.
  const near = project(view, { x: 0, y: FLOOR_Y, z: -1.4 });
  const floor = ctx.createLinearGradient(0, foot.y, 0, Math.min(view.height, near.y));
  floor.addColorStop(0, '#6f6a64');
  floor.addColorStop(1, '#8b857d');
  quad(ctx, view, [
    { x: -30, y: FLOOR_Y, z: -1.5 },
    { x: 30, y: FLOOR_Y, z: -1.5 },
    { x: 30, y: FLOOR_Y, z: FAR_WALL },
    { x: -30, y: FLOOR_Y, z: FAR_WALL },
  ], floor);
  const wood = loadedImage(woodFloor);
  if (wood) texturedPlane(ctx, (p) => project(view, p), wood, { x0: -14, x1: 14, z0: -1.5, z1: FAR_WALL, y: FLOOR_Y }, 1.7, '#c49a6c');
}

/** The room never changes during a game, so it is painted once per size. */
const backdrop = createBackdrop((ctx, width, height) => {
  drawRoom(ctx, { width, height });
});

function drawTable(ctx: CanvasRenderingContext2D, view: View) {
  // Legs and undercarriage.
  ctx.strokeStyle = '#26282b';
  ctx.lineWidth = 4;
  for (const z of [0.3, LENGTH - 0.3]) {
    for (const x of [-HALF_WIDTH + 0.15, HALF_WIDTH - 0.15]) line(ctx, view, { x, y: -0.03, z }, { x, y: FLOOR_Y, z });
  }
  // Shadow on the floor.
  quad(ctx, view, [
    { x: -HALF_WIDTH, y: FLOOR_Y, z: 0.1 },
    { x: HALF_WIDTH, y: FLOOR_Y, z: 0.1 },
    { x: HALF_WIDTH + 0.1, y: FLOOR_Y, z: LENGTH + 0.1 },
    { x: -HALF_WIDTH + 0.1, y: FLOOR_Y, z: LENGTH + 0.1 },
  ], 'rgba(0,0,0,0.25)');
  // Front apron.
  quad(ctx, view, [
    { x: -HALF_WIDTH, y: 0, z: 0 },
    { x: HALF_WIDTH, y: 0, z: 0 },
    { x: HALF_WIDTH, y: -0.03, z: 0 },
    { x: -HALF_WIDTH, y: -0.03, z: 0 },
  ], '#163a66');
  const a = project(view, { x: 0, y: 0, z: 0 });
  const b = project(view, { x: 0, y: 0, z: LENGTH });
  const top = ctx.createLinearGradient(0, b.y, 0, a.y);
  top.addColorStop(0, '#1c4a80');
  top.addColorStop(1, '#245c9c');
  quad(ctx, view, [
    { x: -HALF_WIDTH, y: 0, z: 0 },
    { x: HALF_WIDTH, y: 0, z: 0 },
    { x: HALF_WIDTH, y: 0, z: LENGTH },
    { x: -HALF_WIDTH, y: 0, z: LENGTH },
  ], top);
  // White lines: edges and centre line.
  ctx.strokeStyle = '#f2f2f0';
  ctx.lineWidth = 2;
  const e = 0.01;
  line(ctx, view, { x: -HALF_WIDTH + e, y: 0, z: 0 }, { x: -HALF_WIDTH + e, y: 0, z: LENGTH });
  line(ctx, view, { x: HALF_WIDTH - e, y: 0, z: 0 }, { x: HALF_WIDTH - e, y: 0, z: LENGTH });
  line(ctx, view, { x: -HALF_WIDTH, y: 0, z: e }, { x: HALF_WIDTH, y: 0, z: e });
  line(ctx, view, { x: -HALF_WIDTH, y: 0, z: LENGTH - e }, { x: HALF_WIDTH, y: 0, z: LENGTH - e });
  ctx.lineWidth = 1;
  line(ctx, view, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: LENGTH });
}

function drawNet(ctx: CanvasRenderingContext2D, view: View) {
  const w = HALF_WIDTH + 0.15;
  quad(ctx, view, [
    { x: -w, y: NET.height, z: NET.z },
    { x: w, y: NET.height, z: NET.z },
    { x: w, y: 0, z: NET.z },
    { x: -w, y: 0, z: NET.z },
  ], 'rgba(20,20,24,0.45)');
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  for (let x = -w; x <= w; x += 0.05) line(ctx, view, { x, y: 0, z: NET.z }, { x, y: NET.height, z: NET.z });
  ctx.strokeStyle = '#f4f4f2';
  ctx.lineWidth = 3;
  line(ctx, view, { x: -w, y: NET.height, z: NET.z }, { x: w, y: NET.height, z: NET.z });
  ctx.strokeStyle = '#2b2b2b';
  ctx.lineWidth = 4;
  line(ctx, view, { x: -w, y: -0.02, z: NET.z }, { x: -w, y: NET.height, z: NET.z });
  line(ctx, view, { x: w, y: -0.02, z: NET.z }, { x: w, y: NET.height, z: NET.z });
}

function drawPaddle(ctx: CanvasRenderingContext2D, view: View, p: P3, tilt: number, alpha: number, face: string) {
  const s = project(view, p);
  const r = PADDLE_HALF * 0.7 * s.scale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(s.x, s.y);
  ctx.rotate(tilt);
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(-r * 0.14, r * 0.8, r * 0.28, r * 0.9);
  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.04, r * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 1.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The colleague at the far end: a simple standing figure behind their paddle. */
function drawOpponent(ctx: CanvasRenderingContext2D, view: View, x: number, time: number) {
  const z = LENGTH + 0.55;
  const bob = Math.sin(time * 6) * 0.01;
  const feet = project(view, { x, y: FLOOR_Y, z });
  const hips = project(view, { x, y: -0.05 + bob, z });
  const shoulders = project(view, { x, y: 0.45 + bob, z });
  const head = project(view, { x, y: 0.62 + bob, z });
  const k = hips.scale;
  // Legs.
  ctx.fillStyle = '#2f3540';
  ctx.fillRect(hips.x - 0.17 * k, hips.y, 0.14 * k, feet.y - hips.y);
  ctx.fillRect(hips.x + 0.03 * k, hips.y, 0.14 * k, feet.y - hips.y);
  // Torso.
  ctx.fillStyle = '#c0533f';
  ctx.beginPath();
  ctx.roundRect(shoulders.x - 0.21 * k, shoulders.y, 0.42 * k, hips.y - shoulders.y + 0.04 * k, 0.06 * k);
  ctx.fill();
  // Head.
  ctx.fillStyle = '#c99a78';
  ctx.beginPath();
  ctx.arc(head.x, head.y, 0.1 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a20';
  ctx.beginPath();
  ctx.arc(head.x, head.y - 0.03 * k, 0.1 * k, Math.PI, 0);
  ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, view: View, b: P3) {
  const overTable = Math.abs(b.x) <= HALF_WIDTH && b.z >= 0 && b.z <= LENGTH;
  const groundY = overTable ? 0 : FLOOR_Y;
  const sh = project(view, { x: b.x, y: groundY, z: b.z });
  const lift = Math.max(0, b.y - groundY);
  ctx.fillStyle = `rgba(0,0,0,${String(Math.max(0.1, 0.4 - lift * 0.3))})`;
  ctx.beginPath();
  ctx.ellipse(sh.x, sh.y, 0.025 * sh.scale, 0.01 * sh.scale, 0, 0, Math.PI * 2);
  ctx.fill();
  const s = project(view, b);
  const r = Math.max(2.5, 0.022 * s.scale);
  const g = ctx.createRadialGradient(s.x - r * 0.3, s.y - r * 0.3, r * 0.1, s.x, s.y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#f0a040');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
}

export interface Frame {
  readonly ball: Ball | null;
  readonly you: number;
  readonly them: number;
  readonly time: number;
}

export function drawScene(ctx: CanvasRenderingContext2D, view: View, frame: Frame) {
  backdrop(ctx, view.width, view.height, `${loadedImage(woodFloor) ? 'wood' : ''}|${loadedImage(concrete) ? 'plaster' : ''}`);
  drawOpponent(ctx, view, frame.them, frame.time);
  drawPaddle(ctx, view, { x: frame.them, y: 0.18, z: LENGTH + REACH_Z }, 0.3, 1, '#b8262b');
  drawTable(ctx, view);
  const b = frame.ball;
  if (b && b.z > NET.z) drawBall(ctx, view, b);
  drawNet(ctx, view);
  if (b && b.z <= NET.z) drawBall(ctx, view, b);
  drawPaddle(ctx, view, { x: frame.you, y: 0.12, z: -REACH_Z - 0.1 }, -0.25, 0.6, '#1f1f1f');
}
