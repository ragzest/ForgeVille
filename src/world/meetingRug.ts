import { CanvasTexture, SRGBColorSpace } from 'three';

/**
 * The boardroom rug's pattern: a navy field crossed by sweeping arcs, a grey
 * band and fine teal stripes, with a burnt-orange quarter circle at one end
 * and a few pale pinstripes, as in the user's reference photo. Painted once
 * on a canvas; the carpet pile comes from the normal map. Null without canvas.
 */
export function paintMeetingRug(width: number, depth: number): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const px = 160;
  const w = Math.round(width * px);
  const h = Math.round(depth * px);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const r = 0.12 * px;
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.clip();
  g.fillStyle = '#1c2840';
  g.fillRect(0, 0, w, h);
  // Burnt-orange quarter circle in the far corner, under everything else.
  g.fillStyle = '#b8582c';
  g.beginPath();
  g.arc(w * 1.02, h * 1.05, h * 0.62, 0, Math.PI * 2);
  g.fill();
  // A broad slate band sweeping across.
  const cx = -w * 0.25;
  const cy = h * 1.6;
  g.lineCap = 'butt';
  g.strokeStyle = '#4b525c';
  g.lineWidth = h * 0.3;
  g.beginPath();
  g.arc(cx, cy, w * 0.82, -Math.PI / 2, 0);
  g.stroke();
  // Fine teal stripes following the same curve.
  g.strokeStyle = '#2f8c88';
  for (let i = 0; i < 4; i++) {
    g.lineWidth = h * (i === 1 ? 0.03 : 0.014);
    g.beginPath();
    g.arc(cx, cy, w * 0.82 + h * 0.2 + i * h * 0.055, -Math.PI / 2, 0);
    g.stroke();
  }
  // Pale pinstripes the other way.
  g.strokeStyle = '#7d848d';
  g.lineWidth = h * 0.005;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(w * 1.3, -h * 0.7, w * 0.75 + i * h * 0.04, Math.PI / 2, Math.PI);
    g.stroke();
  }
  // A darker border, like a bound edge.
  g.strokeStyle = '#141c2e';
  g.lineWidth = px * 0.06;
  g.beginPath();
  g.roundRect(0, 0, w, h, r);
  g.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
