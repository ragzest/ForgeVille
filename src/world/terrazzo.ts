import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

/**
 * Black terrazzo (style guide v4: kitchen and cafe counters): a near-black
 * ground scattered with white, grey and a few burnt-orange chips, painted
 * once on a tiling canvas. Honed, so fairly matte. Plain colour without canvas.
 */

let material: MeshStandardMaterial | null = null;

function chips(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#26272a';
  g.fillRect(0, 0, size, size);
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const colours = ['#e9e6df', '#bfbcb5', '#8c8a86', '#5d5c5a', '#b8582c'];
  for (let i = 0; i < 520; i++) {
    const c = rand();
    g.fillStyle = colours[c < 0.03 ? 4 : Math.floor(rand() * 4)] ?? '#bfbcb5';
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * rand() * 3.2;
    const squash = 0.5 + rand() * 0.5;
    const turn = rand() * Math.PI;
    // Irregular chips: a squashed, turned ellipse, drawn again across the edges so it tiles.
    for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]] as const) {
      g.beginPath();
      g.ellipse(x + dx, y + dy, r, r * squash, turn, 0, Math.PI * 2);
      g.fill();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

export function terrazzo(): MeshStandardMaterial {
  if (!material) {
    const map = chips();
    material = new MeshStandardMaterial({ color: map ? '#ffffff' : '#2b2c2e', map, roughness: 0.38, metalness: 0 });
  }
  return material;
}
