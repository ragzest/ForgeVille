import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { COLORS } from '../ui/tokens.ts';
import type { FloorTheme, FloorThemeId } from '../ui/themes.ts';

/**
 * Shared materials and geometries. The office is physically based: every
 * solid uses a `MeshStandardMaterial` with a finish (roughness, metalness)
 * and is lit by the sun, the sky, and an environment map of a bright room.
 * Materials are cached by colour and finish (and per floor theme), so
 * repeated desks, chairs, monitors, and plants share GPU resources.
 */

/** How a surface reflects light. */
export type Finish = 'matte' | 'satin' | 'gloss' | 'plastic' | 'metal' | 'fabric' | 'skin';

export const FINISHES: Readonly<Record<Finish, { roughness: number; metalness: number }>> = {
  matte: { roughness: 0.92, metalness: 0 },
  satin: { roughness: 0.55, metalness: 0 },
  gloss: { roughness: 0.22, metalness: 0 },
  plastic: { roughness: 0.42, metalness: 0 },
  metal: { roughness: 0.32, metalness: 0.9 },
  fabric: { roughness: 1, metalness: 0 },
  skin: { roughness: 0.6, metalness: 0 },
};

const surfaceCache = new Map<string, MeshStandardMaterial>();

/** One shared physically based material per colour and finish. */
export function surface(color: string, finish: Finish = 'matte'): MeshStandardMaterial {
  const key = `${color}|${finish}`;
  let material = surfaceCache.get(key);
  if (!material) {
    material = new MeshStandardMaterial({ color, ...FINISHES[finish] });
    surfaceCache.set(key, material);
  }
  return material;
}

const glowCache = new Map<string, MeshBasicMaterial>();

/** Unlit, untoned colour for things that emit light: screens, lamps, lit windows. */
export function glow(color: string): MeshBasicMaterial {
  let material = glowCache.get(color);
  if (!material) {
    material = new MeshBasicMaterial({ color, toneMapped: false });
    glowCache.set(color, material);
  }
  return material;
}

/** Clothes are fabric. */
export const shirtMaterial = (color: string) => surface(color, 'fabric');

/** Materials that look the same on every floor. */
export const MATERIALS = {
  skin: surface(COLORS.skin, 'skin'),
  trousers: surface(COLORS.trousers, 'fabric'),
  metal: surface(COLORS.metal, 'metal'),
  bezel: surface(COLORS.bezel, 'plastic'),
  screen: glow(COLORS.screen),
  whiteboard: surface(COLORS.whiteboard, 'gloss'),
  ink: new MeshBasicMaterial({ color: COLORS.ink }),
  eyeWhite: new MeshBasicMaterial({ color: '#ffffff' }),
  blush: new MeshBasicMaterial({ color: '#ff9fa8', transparent: true, opacity: 0.55 }),
  markDanger: glow(COLORS.danger),
  markAmber: glow(COLORS.amber),
  markReview: glow(COLORS.review),
  markSuccess: glow(COLORS.success),
  markLight: glow(COLORS.paper),
} as const;

export type ThemeMaterials = ReturnType<typeof buildThemeMaterials>;

const themeCache = new Map<FloorThemeId, ThemeMaterials>();

/** Every surface colour for one floor theme, built once per theme. */
export function themeMaterials(theme: FloorTheme): ThemeMaterials {
  let materials = themeCache.get(theme.id);
  if (!materials) {
    materials = buildThemeMaterials(theme);
    themeCache.set(theme.id, materials);
  }
  return materials;
}

function buildThemeMaterials(theme: FloorTheme) {
  const c = theme.scene;
  const floor = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0 });
  const planks = plankTexture(c.floor, c.floorSeam);
  if (planks) floor.map = planks;
  else floor.color = new Color(c.floor);
  return {
    floor,
    wall: surface(c.wall),
    wallStripe: surface(c.wallStripe, 'satin'),
    skirting: surface(c.skirting, 'satin'),
    // Ceilings catch light bounced up off the floor and desks; a faint glow stands in for it.
    ceiling: new MeshStandardMaterial({ color: c.ceiling, roughness: 0.95, metalness: 0, emissive: c.ceiling, emissiveIntensity: theme.sky.lampsOn ? 0.25 : 0.45 }),
    lamp: glow(c.lamp),
    wood: surface(c.wood, 'satin'),
    deskTop: surface(c.deskTop, 'satin'),
    fabric: surface(c.fabric, 'fabric'),
    rug: surface(c.rug, 'fabric'),
    rugEdge: surface(c.rugEdge, 'fabric'),
    leaf: surface(c.leaf, 'satin'),
    leafDark: surface(c.leafDark, 'satin'),
    pot: surface(c.pot, 'gloss'),
    trim: surface(c.trim, 'metal'),
    accent: surface(theme.accent, 'satin'),
    accentGlow: glow(theme.accent),
    /** Clear glass: mostly see-through, with sharp reflections of the room. */
    window: new MeshStandardMaterial({ color: c.glass, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }),
    city: surface(c.city),
    cityWindow: theme.sky.lampsOn ? glow(c.cityWindow) : surface(c.cityWindow, 'gloss'),
    /** Additive pool of screen light on a desk. */
    screenPool: new MeshBasicMaterial({
      map: radialTexture(),
      color: new Color(theme.accent).lerp(new Color('#a9d4ff'), 0.6),
      transparent: true,
      opacity: theme.sky.screenGlow,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
    /** Additive halo under a ceiling lamp, only when lamps are on. */
    lampPool: new MeshBasicMaterial({
      map: radialTexture(),
      color: c.lamp,
      transparent: true,
      opacity: theme.sky.lampsOn ? 0.32 : 0,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  };
}

// ---------------------------------------------------------------------------
// Procedural textures. Canvas is unavailable in some test environments; these
// return null there and callers fall back to flat colour.

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  return ctx ? [canvas, ctx] : null;
}

/** Deterministic 0–1 noise from an integer, so planks look the same every load. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** Wood planks: staggered boards with a slight tone change and dark seams. 1 repeat ≈ 2 m. */
function plankTexture(base: string, seam: string): CanvasTexture | null {
  const made = canvas2d(512, 512);
  if (!made) return null;
  const [canvas, ctx] = made;
  const rows = 8;
  const rowH = canvas.height / rows;
  const baseColor = new Color(base);
  const board = canvas.width / 2;
  for (let r = 0; r < rows; r++) {
    // Stagger each row; boards wrap so the texture tiles seamlessly.
    const offset = hash(r) * board;
    for (let k = -1; k < 2; k++) {
      const x = offset + k * board;
      const tone = baseColor.clone().offsetHSL(0, 0, (hash(r * 7 + ((k + 2) % 2)) - 0.5) * 0.07);
      ctx.fillStyle = `#${tone.getHexString()}`;
      ctx.fillRect(x, r * rowH, board, rowH);
      ctx.fillStyle = seam;
      ctx.fillRect(x, r * rowH, 3, rowH);
    }
    ctx.fillStyle = seam;
    ctx.fillRect(0, r * rowH, canvas.width, 3);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

let radial: CanvasTexture | null | undefined;

/** Soft white disc fading to transparent, for fake light pools. */
function radialTexture(): CanvasTexture | null {
  if (radial !== undefined) return radial;
  const made = canvas2d(128, 128);
  if (!made) return (radial = null);
  const [canvas, ctx] = made;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  radial = new CanvasTexture(canvas);
  return radial;
}

// ---------------------------------------------------------------------------
// Geometry

function starShape(points = 5, outer = 0.5, inner = 0.22): Shape {
  const shape = new Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const [x, y] = [Math.cos(a) * r, Math.sin(a) * r];
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export const GEOMETRIES = {
  /** 1×1×1 box; meshes scale it to size. */
  box: new BoxGeometry(1, 1, 1),
  /** 1×1 plane lying flat after a -90° x rotation. */
  plane: new PlaneGeometry(1, 1),
  /** Unit-height cylinder, radius 0.5. */
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 16),
  /** Low-poly blob for foliage, radius 0.5. */
  blob: new IcosahedronGeometry(0.5, 0),
  sphere: new SphereGeometry(0.5, 16, 12),
  /** Unit-height cone, radius 0.5. */
  cone: new ConeGeometry(0.5, 1, 12),
  /** Capsule, radius 0.5, total height 2 (a 1-unit body plus two rounded caps). */
  capsule: new CapsuleGeometry(0.5, 1, 4, 12),
  /** Flat octagon facing +z, radius 0.5: a stop sign. */
  octagon: new CylinderGeometry(0.5, 0.5, 0.08, 8).rotateX(Math.PI / 2).rotateZ(Math.PI / 8),
  /** Ring facing +z, outer radius ~0.5. */
  ring: new TorusGeometry(0.4, 0.09, 8, 24),
  /** Five-point star facing +z, radius 0.5. */
  star: new ExtrudeGeometry(starShape(), { depth: 0.08, bevelEnabled: false }),
} as const;

export type GeometryName = keyof typeof GEOMETRIES;
