import type { Projector } from './photo.ts';

/** A run of floor-to-ceiling glazing on a far wall at depth `z`, between heights `bottom` and `top`. */
export interface Glazing {
  readonly x0: number;
  readonly x1: number;
  readonly z: number;
  readonly bottom: number;
  readonly top: number;
}

/**
 * Floor-to-ceiling glazing as in the office: sky, distant glass towers, and a
 * lawn with trees, behind dark mullions every 1.5 m with a soft reflection.
 */
export function paintGlazing(ctx: CanvasRenderingContext2D, project: Projector, g: Glazing) {
  const { x0: gx0, x1: gx1, top: gTop, bottom: gBottom, z: FAR_WALL } = g;
  const glassTop = project({ x: 0, y: gTop, z: FAR_WALL });
  const glassBottom = project({ x: 0, y: gBottom, z: FAR_WALL });
  const left = project({ x: gx0, y: 0, z: FAR_WALL }).x;
  const right = project({ x: gx1, y: 0, z: FAR_WALL }).x;
  const sky = ctx.createLinearGradient(0, glassTop.y, 0, glassBottom.y);
  sky.addColorStop(0, '#8fb6d8');
  sky.addColorStop(0.55, '#d3e2ea');
  sky.addColorStop(1, '#e9eadf');
  ctx.fillStyle = sky;
  ctx.fillRect(left, glassTop.y, right - left, glassBottom.y - glassTop.y);
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, glassTop.y, right - left, glassBottom.y - glassTop.y);
  ctx.clip();
  // Distant towers with faint floor lines.
  for (let i = 0; i < 16; i++) {
    const bx = gx0 + i * 0.78;
    const bh = 0.9 + (((i * 53) % 11) / 11) * 1.3;
    const t = project({ x: bx, y: gBottom + bh, z: FAR_WALL });
    const r = project({ x: bx + 0.62, y: gBottom, z: FAR_WALL });
    ctx.fillStyle = i % 3 === 0 ? 'rgba(150,170,188,0.75)' : 'rgba(176,192,205,0.7)';
    ctx.fillRect(t.x, t.y, r.x - t.x, glassBottom.y - t.y);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let y = t.y + 4; y < glassBottom.y; y += 6) ctx.fillRect(t.x, y, r.x - t.x, 1);
  }
  // Lawn and trees outside.
  const lawn = project({ x: 0, y: gBottom + 0.45, z: FAR_WALL });
  ctx.fillStyle = '#7f9a6a';
  ctx.fillRect(left, lawn.y, right - left, glassBottom.y - lawn.y);
  for (let i = 0; i < 9; i++) {
    const tx = gx0 + 0.6 + i * 1.35;
    const trunk = project({ x: tx, y: gBottom + 0.45, z: FAR_WALL });
    const crown = project({ x: tx, y: gBottom + 1.05 + (i % 3) * 0.12, z: FAR_WALL });
    const rr = 0.32 * crown.scale;
    ctx.fillStyle = '#6b4f3a';
    ctx.fillRect(trunk.x - rr * 0.08, crown.y, rr * 0.16, trunk.y - crown.y);
    ctx.fillStyle = i % 2 ? '#5f7f4f' : '#6f8f58';
    ctx.beginPath();
    ctx.ellipse(crown.x, crown.y, rr, rr * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // A soft reflection across the glass.
  const sheen = ctx.createLinearGradient(left, glassTop.y, right, glassBottom.y);
  sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(left, glassTop.y, right - left, glassBottom.y - glassTop.y);
  ctx.restore();
  // Mullions and transoms.
  ctx.fillStyle = '#2d3135';
  for (let x = gx0; x <= gx1 + 1e-6; x += 1.5) {
    const m = project({ x, y: 0, z: FAR_WALL });
    ctx.fillRect(m.x - Math.max(2, m.scale * 0.03), glassTop.y, Math.max(4, m.scale * 0.06), glassBottom.y - glassTop.y);
  }
  ctx.fillRect(left, glassTop.y - 3, right - left, 6);
  ctx.fillRect(left, glassBottom.y - 3, right - left, 6);
}
