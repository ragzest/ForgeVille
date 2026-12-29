/**
 * Photographic surfaces for the 2D game views: the same CC0 textures the 3D
 * office uses, laid in perspective onto a floor and cached, so a game's room
 * matches the office it opens from. Static parts are painted once per size.
 */

const images = new Map<string, HTMLImageElement>();

/** The image for a URL once it has loaded, or null while it loads (or if it fails). */
export function loadedImage(url: string): HTMLImageElement | null {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    images.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export type Projector = (p: { x: number; y: number; z: number }) => { x: number; y: number; scale: number };

export interface Plane {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
  readonly y: number;
}

/** Depth along a plane at a screen row, by bisection (screen y falls as z grows). */
function zAtRow(project: Projector, plane: Plane, row: number): number {
  let lo = plane.z0;
  let hi = plane.z1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (project({ x: 0, y: plane.y, z: mid }).y > row) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Lays a tiling texture flat on a horizontal plane in perspective, tinted by
 * `tint` (the textures are grey detail maps). `tile` is metres per repeat.
 */
export function texturedPlane(ctx: CanvasRenderingContext2D, project: Projector, img: HTMLImageElement, plane: Plane, tile: number, tint: string) {
  const pattern = ctx.createPattern(img, 'repeat');
  if (!pattern) return;
  const k = tile / img.naturalWidth;
  const near = project({ x: 0, y: plane.y, z: plane.z0 }).y;
  const far = project({ x: 0, y: plane.y, z: plane.z1 }).y;
  const top = Math.min(near, far);
  const bottom = Math.max(near, far);
  const band = 2;
  ctx.save();
  ctx.fillStyle = pattern;
  for (let row = Math.floor(top); row < bottom; row += band) {
    const za = zAtRow(project, plane, Math.min(bottom, row + band));
    const zb = zAtRow(project, plane, row);
    const a = project({ x: 0, y: plane.y, z: za });
    const b = project({ x: 0, y: plane.y, z: zb });
    const mid = project({ x: 0, y: plane.y, z: (za + zb) / 2 });
    const d = (b.y - a.y) / Math.max(1e-6, zb - za);
    ctx.save();
    // Texture space (pixels of the image) → metres → screen for this thin slice.
    ctx.transform(mid.scale * k, 0, 0, d * k, mid.x, a.y - d * za);
    ctx.fillRect(plane.x0 / k, za / k, (plane.x1 - plane.x0) / k, (zb - za) / k + 0.5);
    ctx.restore();
  }
  ctx.restore();
  tintPlane(ctx, project, plane, tint);
}

/** Multiplies a colour over a plane's outline. */
export function tintPlane(ctx: CanvasRenderingContext2D, project: Projector, plane: Plane, tint: string) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tint;
  ctx.beginPath();
  const corners = [
    { x: plane.x0, z: plane.z0 },
    { x: plane.x1, z: plane.z0 },
    { x: plane.x1, z: plane.z1 },
    { x: plane.x0, z: plane.z1 },
  ];
  corners.forEach((c, i) => {
    const s = project({ x: c.x, y: plane.y, z: c.z });
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A flat (front-on) textured rectangle, tinted: cabinets, wall panels. */
export function texturedRect(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, pxPerRepeat: number, tint: string) {
  const pattern = ctx.createPattern(img, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const k = pxPerRepeat / img.naturalWidth;
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w / k, h / k);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tint;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/**
 * Paints static scenery once into an offscreen canvas and reuses it until the
 * view size or `version` (e.g. a texture finishing loading) changes.
 */
export function createBackdrop(paint: (ctx: CanvasRenderingContext2D, width: number, height: number) => void) {
  let canvas: HTMLCanvasElement | null = null;
  let key = '';
  return (ctx: CanvasRenderingContext2D, width: number, height: number, version: string) => {
    const dpr = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2);
    const next = `${String(width)}x${String(height)}@${String(dpr)}|${version}`;
    if (!canvas || key !== next) {
      canvas ??= document.createElement('canvas');
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const off = canvas.getContext('2d');
      if (!off) return;
      off.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(off, width, height);
      key = next;
    }
    ctx.drawImage(canvas, 0, 0, width, height);
  };
}
