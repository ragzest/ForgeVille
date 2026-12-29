import concrete from '../../world/textures/concrete_albedo.webp';
import woodFloor from '../../world/textures/wood-floor_albedo.webp';
import { createBackdrop, loadedImage, texturedPlane, texturedRect } from '../photo.ts';
import { paintGlazing } from '../scenery.ts';
import { BALL_RADIUS, BIN, HAND, type Setup, type Vec3 } from './logic.ts';

/**
 * Paints the paper-toss scene on a 2D canvas with a simple perspective camera:
 * the aisle floor, the far wall and windows, the bin, the fan, and the ball.
 * Cheap enough to run every frame on any laptop.
 */

const CAMERA = { x: 0, y: 1.55, z: -1.4, pitch: 0.15, fov: (52 * Math.PI) / 180 };
const COS = Math.cos(CAMERA.pitch);
const SIN = Math.sin(CAMERA.pitch);
const FAR_WALL = 9;

// Start fetching the photographic surfaces as soon as the game's code loads.
loadedImage(woodFloor);
loadedImage(concrete);

export interface View {
  readonly width: number;
  readonly height: number;
}

interface Screen {
  x: number;
  y: number;
  /** Pixels per metre at this depth. */
  scale: number;
}

export function project(view: View, p: Vec3): Screen {
  const dx = p.x - CAMERA.x;
  const dy = p.y - CAMERA.y;
  const dz = p.z - CAMERA.z;
  const depth = Math.max(0.05, dz * COS - dy * SIN);
  const up = dy * COS + dz * SIN;
  const focal = view.height / 2 / Math.tan(CAMERA.fov / 2);
  return { x: view.width / 2 + (focal * dx) / depth, y: view.height / 2 - (focal * up) / depth, scale: focal / depth };
}

function poly(ctx: CanvasRenderingContext2D, view: View, points: Vec3[]) {
  ctx.beginPath();
  points.forEach((p, i) => {
    const s = project(view, p);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function drawRoom(ctx: CanvasRenderingContext2D, view: View) {
  const { width: w, height: h } = view;
  // Far wall fills the top; floor is drawn over its lower part.
  const wallTop = project(view, { x: 0, y: 3, z: FAR_WALL });
  const wallFoot = project(view, { x: 0, y: 0, z: FAR_WALL });
  const wall = ctx.createLinearGradient(0, wallTop.y, 0, wallFoot.y);
  wall.addColorStop(0, '#d9d6cf');
  wall.addColorStop(1, '#c9c4ba');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, wallFoot.y + 1);
  // Fine plaster grain from the concrete scan, barely tinted.
  const plaster = loadedImage(concrete);
  if (plaster) {
    texturedRect(ctx, plaster, 0, wallTop.y, w, wallFoot.y - wallTop.y + 1, 420, '#dcd8cf');
    // Paint over it, so only a hint of the grain shows through.
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = wall;
    ctx.fillRect(0, wallTop.y, w, wallFoot.y - wallTop.y + 1);
    ctx.globalAlpha = 1;
  }
  // Ceiling band with a strip light.
  ctx.fillStyle = '#ecebe6';
  ctx.fillRect(0, 0, w, Math.max(0, wallTop.y));
  const lamp = project(view, { x: 0, y: 3, z: 4 });
  ctx.fillStyle = 'rgba(255,252,240,0.95)';
  ctx.fillRect(lamp.x - lamp.scale * 0.8, lamp.y - 3, lamp.scale * 1.6, 6);

  paintGlazing(ctx, (p) => project(view, p), { x0: -6, x1: 6, z: FAR_WALL, bottom: 0.12, top: 2.75 });

  // Oak floor running away from the camera.
  poly(ctx, view, [
    { x: -40, y: 0, z: -1.2 },
    { x: 40, y: 0, z: -1.2 },
    { x: 40, y: 0, z: FAR_WALL },
    { x: -40, y: 0, z: FAR_WALL },
  ]);
  const near = project(view, { x: 0, y: 0, z: -1.2 });
  const floor = ctx.createLinearGradient(0, wallFoot.y, 0, Math.min(h, near.y));
  floor.addColorStop(0, '#8d6a49');
  floor.addColorStop(1, '#c29a6e');
  ctx.fillStyle = floor;
  ctx.fill();
  const wood = loadedImage(woodFloor);
  if (wood) {
    // The office's own oak laminate, laid in perspective.
    texturedPlane(ctx, (p) => project(view, p), wood, { x0: -12, x1: 12, z0: -1.2, z1: FAR_WALL, y: 0 }, 1.7, '#c79b6d');
    poly(ctx, view, [
      { x: -40, y: 0, z: -1.2 },
      { x: 40, y: 0, z: -1.2 },
      { x: 40, y: 0, z: FAR_WALL },
      { x: -40, y: 0, z: FAR_WALL },
    ]);
  }
  ctx.save();
  ctx.clip();
  if (!wood) {
    ctx.strokeStyle = 'rgba(70,45,25,0.22)';
    ctx.lineWidth = 1;
    for (let x = -12; x <= 12; x += 0.2) {
      const a = project(view, { x, y: 0, z: -1.2 });
      const b = project(view, { x, y: 0, z: FAR_WALL });
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Staggered plank ends.
    for (let z = -1.2; z < FAR_WALL; z += 1.2) {
      for (let x = -12; x < 12; x += 0.2) {
        const zz = z + ((Math.round(x * 5) * 7) % 6) * 0.2;
        const a = project(view, { x, y: 0, z: zz });
        const b = project(view, { x: x + 0.2, y: 0, z: zz });
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }
  // Soft pool of light from the ceiling.
  const pool = project(view, { x: 0, y: 0, z: 4 });
  const glowR = pool.scale * 3;
  const light = ctx.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, glowR);
  light.addColorStop(0, 'rgba(255,240,210,0.22)');
  light.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.fillStyle = light;
  ctx.fillRect(pool.x - glowR, pool.y - glowR, glowR * 2, glowR * 2);
  ctx.restore();

  // Skirting board.
  poly(ctx, view, [
    { x: -40, y: 0.1, z: FAR_WALL },
    { x: 40, y: 0.1, z: FAR_WALL },
    { x: 40, y: 0, z: FAR_WALL },
    { x: -40, y: 0, z: FAR_WALL },
  ]);
  ctx.fillStyle = '#efede8';
  ctx.fill();
}

function drawShadow(ctx: CanvasRenderingContext2D, view: View, x: number, z: number, radius: number, alpha: number) {
  const s = project(view, { x, y: 0, z });
  const flat = project(view, { x, y: 0, z: z + radius });
  ctx.fillStyle = `rgba(30,20,10,${String(alpha)})`;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, radius * s.scale, Math.max(1, Math.abs(s.y - flat.y)), 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A side table with a desk fan, on the side the wind blows from. */
function drawFan(ctx: CanvasRenderingContext2D, view: View, setup: Setup, time: number) {
  if (setup.wind === 0) return;
  const side = setup.wind > 0 ? -1 : 1;
  const x = side * 1.7;
  const z = setup.distance * 0.5 + 0.9;
  drawShadow(ctx, view, x, z, 0.35, 0.25);
  // Table top and legs.
  ctx.fillStyle = '#4a4440';
  for (const [lx, lz] of [[-0.25, -0.2], [0.25, -0.2], [-0.25, 0.2], [0.25, 0.2]] as const) {
    poly(ctx, view, [
      { x: x + lx - 0.02, y: 0.7, z: z + lz },
      { x: x + lx + 0.02, y: 0.7, z: z + lz },
      { x: x + lx + 0.02, y: 0, z: z + lz },
      { x: x + lx - 0.02, y: 0, z: z + lz },
    ]);
    ctx.fill();
  }
  poly(ctx, view, [
    { x: x - 0.3, y: 0.72, z: z - 0.25 },
    { x: x + 0.3, y: 0.72, z: z - 0.25 },
    { x: x + 0.3, y: 0.72, z: z + 0.25 },
    { x: x - 0.3, y: 0.72, z: z + 0.25 },
  ]);
  ctx.fillStyle = '#d8d2c8';
  ctx.fill();
  // Fan head facing the aisle.
  const hub = project(view, { x, y: 1.0, z });
  const r = 0.17 * hub.scale;
  ctx.fillStyle = '#2b2d30';
  ctx.fillRect(hub.x - r * 0.08, hub.y, r * 0.16, project(view, { x, y: 0.72, z }).y - hub.y);
  ctx.beginPath();
  ctx.ellipse(hub.x, hub.y, r * 0.55, r, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40,44,48,0.9)';
  ctx.fill();
  ctx.save();
  ctx.translate(hub.x, hub.y);
  ctx.scale(0.55, 1);
  ctx.rotate(time * (6 + Math.abs(setup.wind) * 10));
  ctx.fillStyle = 'rgba(200,205,210,0.7)';
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.5, r * 0.22, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = '#9aa0a6';
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.ellipse(hub.x, hub.y, r * 0.55, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Air streaks drifting across the aisle.
  ctx.strokeStyle = `rgba(255,255,255,${String(Math.min(0.5, Math.abs(setup.wind) * 0.18))})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const t = (time * 0.6 + i / 5) % 1;
    const sx = x - side * (0.3 + t * 2.4);
    const a = project(view, { x: sx, y: 0.85 + i * 0.08, z: z - 0.4 + i * 0.2 });
    const b = project(view, { x: sx - side * 0.35, y: 0.85 + i * 0.08, z: z - 0.4 + i * 0.2 });
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawBinBack(ctx: CanvasRenderingContext2D, view: View, setup: Setup) {
  drawShadow(ctx, view, setup.binX + 0.05, setup.distance + 0.05, BIN.radius * 1.3, 0.3);
  const rim = project(view, { x: setup.binX, y: BIN.height, z: setup.distance });
  const rimFront = project(view, { x: setup.binX, y: BIN.height, z: setup.distance - BIN.radius });
  const rx = BIN.radius * rim.scale;
  const ry = Math.max(2, rimFront.y - rim.y);
  ctx.fillStyle = '#16181a';
  ctx.beginPath();
  ctx.ellipse(rim.x, rim.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBinFront(ctx: CanvasRenderingContext2D, view: View, setup: Setup) {
  const rim = project(view, { x: setup.binX, y: BIN.height, z: setup.distance });
  const rimFront = project(view, { x: setup.binX, y: BIN.height, z: setup.distance - BIN.radius });
  const foot = project(view, { x: setup.binX, y: 0, z: setup.distance });
  const footFront = project(view, { x: setup.binX, y: 0, z: setup.distance - BIN.radius * 0.85 });
  const rx = BIN.radius * rim.scale;
  const ry = Math.max(2, rimFront.y - rim.y);
  const fx = BIN.radius * 0.85 * foot.scale;
  const fy = Math.max(2, footFront.y - foot.y);
  // Front half of the tapered body.
  ctx.beginPath();
  ctx.moveTo(rim.x - rx, rim.y);
  ctx.ellipse(rim.x, rim.y, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(foot.x + fx, foot.y);
  ctx.ellipse(foot.x, foot.y, fx, fy, 0, 0, Math.PI, false);
  ctx.closePath();
  const metal = ctx.createLinearGradient(rim.x - rx, 0, rim.x + rx, 0);
  metal.addColorStop(0, '#2a2d31');
  metal.addColorStop(0.35, '#6d737a');
  metal.addColorStop(0.55, '#4a4f55');
  metal.addColorStop(1, '#202326');
  ctx.fillStyle = metal;
  ctx.fill();
  // Wire-mesh slots.
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(10,10,12,0.55)';
  ctx.lineWidth = Math.max(1, rx * 0.04);
  for (let i = -8; i <= 8; i++) {
    const t = i / 9;
    const top = rim.x + rx * Math.sin((t * Math.PI) / 2);
    const bottom = foot.x + fx * Math.sin((t * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(top, rim.y + ry);
    ctx.lineTo(bottom, foot.y + fy);
    ctx.stroke();
  }
  ctx.restore();
  // Rolled rim.
  ctx.strokeStyle = '#9aa1a8';
  ctx.lineWidth = Math.max(2, rx * 0.08);
  ctx.beginPath();
  ctx.ellipse(rim.x, rim.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawBall(ctx: CanvasRenderingContext2D, view: View, p: Vec3, spin: number) {
  drawShadow(ctx, view, p.x, p.z, BALL_RADIUS * 1.4, Math.max(0.08, 0.35 - p.y * 0.12));
  const s = project(view, p);
  const r = Math.max(3, BALL_RADIUS * 1.5 * s.scale);
  const paper = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, r * 0.1, s.x, s.y, r);
  paper.addColorStop(0, '#ffffff');
  paper.addColorStop(0.7, '#e4e2dc');
  paper.addColorStop(1, '#a9a59c');
  ctx.fillStyle = paper;
  ctx.beginPath();
  // A lumpy outline reads as crumpled paper.
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + spin;
    const k = 0.86 + ((i * 7) % 5) * 0.045;
    const x = s.x + Math.cos(a) * r * k;
    const y = s.y + Math.sin(a) * r * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,85,75,0.45)';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(s.x - r * 0.5 * Math.cos(spin), s.y - r * 0.2);
  ctx.lineTo(s.x + r * 0.1, s.y + r * 0.15 * Math.sin(spin));
  ctx.lineTo(s.x + r * 0.45, s.y - r * 0.35);
  ctx.stroke();
}

export interface Frame {
  readonly setup: Setup;
  /** The ball in flight, or null when it is still in the hand. */
  readonly ball: Vec3 | null;
  /** Short preview of the release while aiming. */
  readonly guide: readonly Vec3[];
  readonly time: number;
}

/** The room never changes during a game, so it is painted once per size. */
const backdrop = createBackdrop((ctx, width, height) => {
  drawRoom(ctx, { width, height });
});

export function drawScene(ctx: CanvasRenderingContext2D, view: View, frame: Frame) {
  const { setup, ball, guide, time } = frame;
  backdrop(ctx, view.width, view.height, `${loadedImage(woodFloor) ? 'wood' : ''}|${loadedImage(concrete) ? 'plaster' : ''}`);
  drawFan(ctx, view, setup, time);
  const ballInside = ball !== null && ball.y < BIN.height && Math.hypot(ball.x - setup.binX, ball.z - setup.distance) < BIN.radius;
  const ballBehind = ball !== null && ball.z > setup.distance;
  drawBinBack(ctx, view, setup);
  if (ball && (ballInside || ballBehind)) drawBall(ctx, view, ball, time * 9);
  drawBinFront(ctx, view, setup);
  if (ball && !ballInside && !ballBehind) drawBall(ctx, view, ball, time * 9);

  if (guide.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    guide.forEach((p, i) => {
      const s = project(view, p);
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(2, 3.5 - i * 0.2), 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (!ball) drawBall(ctx, view, HAND, 0.4);
}
