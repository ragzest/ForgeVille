import {
  AdditiveBlending,
  BufferGeometry,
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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLORS } from '../ui/tokens.ts';
import type { FloorTheme, FloorThemeId } from '../ui/themes.ts';
import { FLOOR } from './layout.ts';
import { workstationGeometries } from './workstationGeometry.ts';
import { upholsteryGeometries } from './upholsteryGeometry.ts';
import { SURFACE_SETS, surfaceMaps, tint, type SurfaceSet } from './textures.ts';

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

/**
 * A tinted, textured surface: the set's detail maps under the theme colour.
 * Falls back to the plain colour where textures cannot load.
 */
function textured(color: string, set: SurfaceSet, width: number, depth: number, roughness: number): MeshStandardMaterial {
  const maps = surfaceMaps(set, width, depth);
  if (!maps.map) return new MeshStandardMaterial({ color, roughness, metalness: 0 });
  return new MeshStandardMaterial({ color: tint(color), roughness, metalness: 0, ...maps });
}

const FELT = '#3c3e42';
const FELT_LIGHT = '#5b5e63';

function buildThemeMaterials(theme: FloorTheme) {
  const c = theme.scene;
  const concrete = theme.flooring === 'concrete';
  const floor = textured(c.floor, concrete ? SURFACE_SETS.concrete : SURFACE_SETS.woodFloor, FLOOR.width, FLOOR.depth, concrete ? 0.8 : 0.7);
  return {
    floor,
    wall: surface(c.wall),
    wallStripe: surface(c.wallStripe, 'satin'),
    /** The lift wall: plain charcoal, like the rest of the dark shell. */
    accentWall: surface('#34353a', 'matte'),
    finish: {
      slatPanel: (width: number, height: number) => slatPanel(theme, width, height),
      // The east wall: acoustic felt panels in charcoal and grey, like a woven textile wall.
      felt: surface(FELT, 'fabric'),
      feltAlt: surface(FELT_LIGHT, 'fabric'),
    },
    skirting: surface(c.skirting, 'satin'),
    // Ceilings catch light bounced up off the floor and desks; a faint glow stands in for it.
    // The oak egg-crate paints its own colour; a faint warm glow stands in for light bounced up off the floor.
    ceiling: new MeshStandardMaterial({
      color: '#ffffff',
      map: ceilingTiles(),
      roughness: 0.8,
      metalness: 0,
      emissive: '#3a2a1e',
      emissiveIntensity: theme.sky.lampsOn ? 0.2 : 0.3,
    }),
    lamp: glow(c.lamp),
    /** White plaster round the egg-crate ceiling. */
    bulkhead: surface('#edebe7', 'matte'),
    ceilingFixtures: ceilingFixtureMaterials(theme),
    wood: textured(c.wood, SURFACE_SETS.oakVeneer, 1, 1, 0.55),
    deskTop: textured(c.deskTop, SURFACE_SETS.oakVeneer, 1.4, 0.8, 0.5),
    fabric: surface(c.fabric, 'fabric'),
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
    /** Warm pool a desk pendant throws on the desk top: faint by day, stronger after dark (photo 1). */
    deskPool: new MeshBasicMaterial({
      map: radialTexture(),
      color: '#ffd9a8',
      transparent: true,
      opacity: theme.sky.lampsOn ? 0.26 : 0.16,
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

/** Size of one ceiling texture tile (2 × 2 egg-crate cells), in metres. */
export const CEILING_TILE = 0.6;

let tiles: CanvasTexture | null | undefined;

/** Pixels per tile in the ceiling texture. */
const TILE_PX = 128;

/**
 * An oak egg-crate ceiling (style guide v4, photo 1): a grid of slim oak ribs,
 * 0.3 m apart, over deep cells that fall into shadow. Painted in full colour;
 * the ceiling material leaves it untinted. Four cells to a repeat.
 */
function ceilingTiles(): CanvasTexture | null {
  if (tiles !== undefined) return tiles;
  const size = TILE_PX * 2;
  const made = canvas2d(size, size);
  if (!made) return (tiles = null);
  const [canvas, ctx] = made;
  const cells = 4;
  const cell = size / cells;
  const rib = 7;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const x = i * cell;
      const y = j * cell;
      // The cell: lit oak sides near the ribs, falling to a dark void in the middle.
      const g = ctx.createRadialGradient(
        x + cell / 2,
        y + cell / 2,
        2,
        x + cell / 2,
        y + cell / 2,
        cell * 0.62,
      );
      const k = hash(i * 7 + j * 13 + 5);
      g.addColorStop(0, '#3b281a');
      g.addColorStop(0.6, '#5a3d27');
      g.addColorStop(1, k > 0.5 ? '#7d5636' : '#734f31');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);
    }
  }
  // Ribs: the lit underside of each oak fin, with a little grain.
  for (let i = 0; i <= cells; i++) {
    const at = i * cell;
    ctx.fillStyle = '#946a43';
    ctx.fillRect(at - rib / 2, 0, rib, size);
    ctx.fillRect(0, at - rib / 2, size, rib);
  }
  for (let n = 0; n < 900; n++) {
    ctx.fillStyle = `rgba(110,70,40,${String(0.15 + hash(n + 3) * 0.2)})`;
    const along = Math.floor(hash(n + 1) * size);
    const across =
      Math.floor(hash(n + 2) * (cells + 1)) * cell -
      rib / 2 +
      Math.floor(hash(n + 4) * rib);
    if (n % 2) ctx.fillRect(across, along, 1, 6);
    else ctx.fillRect(along, across, 6, 1);
  }
  tiles = new CanvasTexture(canvas);
  tiles.colorSpace = SRGBColorSpace;
  tiles.wrapS = RepeatWrapping;
  tiles.wrapT = RepeatWrapping;
  tiles.repeat.set(FLOOR.width / CEILING_TILE / 2, FLOOR.depth / CEILING_TILE / 2);
  tiles.anisotropy = 8;
  tiles.generateMipmaps = true;
  return tiles;
}

/** Slat pitch in metres, and how many slats one texture repeat holds. */
export const SLAT_PITCH = 0.075;
const SLATS_PER_REPEAT = 8;
const slatMaps = new Map<string, { map: CanvasTexture; normal: CanvasTexture } | null>();
const slatPanels = new Map<string, MeshStandardMaterial>();

/** Oak slats on black felt: colour and a normal map that rounds each slat's edges. */
function slatTextures(oak: string): { map: CanvasTexture; normal: CanvasTexture } | null {
  if (slatMaps.has(oak)) return slatMaps.get(oak) ?? null;
  const w = 32 * SLATS_PER_REPEAT;
  const colour = canvas2d(w, 256);
  const normal = canvas2d(w, 4);
  if (!colour || !normal) {
    slatMaps.set(oak, null);
    return null;
  }
  const [cc, c] = colour;
  const [nc, n] = normal;
  const base = new Color(oak);
  c.fillStyle = '#141517';
  c.fillRect(0, 0, w, 256);
  n.fillStyle = 'rgb(128,128,255)';
  n.fillRect(0, 0, w, 4);
  for (let i = 0; i < SLATS_PER_REPEAT; i++) {
    const x = i * 32 + 6;
    // Each slat a touch lighter or darker, with fine vertical grain.
    const tone = base.clone().multiplyScalar(0.92 + hash(i + 11) * 0.16);
    c.fillStyle = '#' + tone.getHexString();
    c.fillRect(x, 0, 20, 256);
    for (let g = 0; g < 26; g++) {
      c.fillStyle = `rgba(70,45,20,${String(0.05 + hash(i * 50 + g) * 0.08)})`;
      c.fillRect(x + Math.floor(hash(i * 50 + g + 7) * 20), 0, 1, 256);
    }
    // Rounded edges: the normal tips left and right across the outer pixels.
    n.fillStyle = 'rgb(40,128,215)';
    n.fillRect(x, 0, 2, 4);
    n.fillStyle = 'rgb(216,128,215)';
    n.fillRect(x + 18, 0, 2, 4);
  }
  const map = new CanvasTexture(cc);
  map.colorSpace = SRGBColorSpace;
  const normalMap = new CanvasTexture(nc);
  for (const t of [map, normalMap]) {
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
  }
  const maps = { map, normal: normalMap };
  slatMaps.set(oak, maps);
  return maps;
}

/** A slatted panel for one floor, `width` × `height` metres, slats at a steady pitch. */
/** Walnut, for slat walls (style guide v4). */
export const WALNUT = '#6b4a33';

/** Walnut slats on black felt, sized to one wall stretch. Reusable for any slat wall: pass its width and height. */
export function slatPanel(
  _theme: FloorTheme,
  width: number,
  height: number,
  wood: string = WALNUT,
): MeshStandardMaterial {
  const key = `${wood}|${width.toFixed(2)}|${height.toFixed(2)}`;
  let material = slatPanels.get(key);
  if (!material) {
    const maps = slatTextures(wood);
    if (!maps)
      material = new MeshStandardMaterial({ color: wood, roughness: 0.6 });
    else {
      const repeat = width / (SLAT_PITCH * SLATS_PER_REPEAT);
      const map = maps.map.clone();
      const normalMap = maps.normal.clone();
      map.repeat.set(repeat, 1);
      normalMap.repeat.set(repeat, 1);
      material = new MeshStandardMaterial({ map, normalMap, roughness: 0.62, metalness: 0 });
    }
    slatPanels.set(key, material);
  }
  return material;
}

let grille: CanvasTexture | null | undefined;

/** A return-air grille: a white frame round a field of dark slots. */
function grilleTexture(): CanvasTexture | null {
  if (grille !== undefined) return grille;
  const made = canvas2d(64, 64);
  if (!made) return (grille = null);
  const [canvas, ctx] = made;
  ctx.fillStyle = '#f2f2f0';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#3a3c40';
  for (let y = 8; y < 56; y += 4) ctx.fillRect(7, y, 50, 2);
  grille = new CanvasTexture(canvas);
  grille.colorSpace = SRGBColorSpace;
  grille.anisotropy = 4;
  return grille;
}

/** Ceiling fixtures for one floor: lamp bezels, lit diffusers, sprinkler chrome, grilles. */
export function ceilingFixtureMaterials(theme: FloorTheme) {
  // Painted to sit with the ceiling: white on a white ceiling, a lighter shade on a dark one.
  const paint = '#' + new Color(theme.scene.ceiling).lerp(new Color('#f4f4f2'), 0.4).getHexString();
  return {
    bezel: surface(paint, 'satin'),
    // Lamps stay on through the day, as in most offices; brightest after dark.
    panel: glow(theme.sky.lampsOn ? theme.scene.lamp : '#fbfcff'),
    chrome: surface('#c9ccd1', 'metal'),
    pendantBody: surface('#1e1f22', 'satin'),
    // Warm-neutral office light (about 4000 K) by day, the floor's lamp colour after dark.
    pendantDiffuser: glow(theme.sky.lampsOn ? theme.scene.lamp : '#fff4e5'),
    grille: new MeshStandardMaterial({ color: paint, map: grilleTexture(), roughness: 0.7, metalness: 0 }),
  };
}

const fabricCache = new Map<string, MeshStandardMaterial>();

/**
 * A photographic surface tinted to `color`, its texture repeated `repeat`
 * times across a part's UVs: bouclé wool upholstery by default, or a rug's
 * pile ('carpet') or oak veneer. Fabric stays matte, never glossy.
 */
export function tintedSurface(color: string, set: 'boucle' | 'carpet' | 'oakVeneer' = 'boucle', repeat = 3): MeshStandardMaterial {
  const key = `${color}|${set}|${repeat.toFixed(2)}`;
  let material = fabricCache.get(key);
  if (!material) {
    const size = SURFACE_SETS[set].size;
    material = textured(color, SURFACE_SETS[set], repeat * size, repeat * size, set === 'oakVeneer' ? 0.5 : 1);
    fabricCache.set(key, material);
  }
  return material;
}

const rugCache = new Map<string, MeshStandardMaterial>();

/** Carpet for one rug size on one floor, so the pile keeps its scale on every rug. */
let herringbone: CanvasTexture | null | undefined;

/** Herringbone plank width in metres; a texture repeat is eight plank widths square. */
export const HERRINGBONE_PLANK = 0.09;

/**
 * Oak herringbone parquet (style guide v4, photo 2): planks four times as long
 * as they are wide, each a touch different in tone, with fine grain and a dark
 * joint. Painted in full colour.
 */
function herringboneTexture(): CanvasTexture | null {
  if (herringbone !== undefined) return herringbone;
  const W = 32;
  const L = W * 4;
  const size = W * 8;
  const made = canvas2d(size, size);
  if (!made) return (herringbone = null);
  const [canvas, ctx] = made;
  ctx.fillStyle = '#5a3f28';
  ctx.fillRect(0, 0, size, size);
  const tones = ['#b07f52', '#a5764b', '#ba895a', '#9c6e45', '#c08f5f'];
  let n = 0;
  const plank = (x: number, y: number, w: number, h: number) => {
    n += 1;
    // Draw each plank at every wrapped position so the tile repeats cleanly.
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        ctx.fillStyle = tones[Math.floor(hash(n * 3 + 1) * tones.length)] ?? '#b07f52';
        ctx.fillRect(x + ox + 0.5, y + oy + 0.5, w - 1, h - 1);
        ctx.fillStyle = 'rgba(70,45,25,0.18)';
        const along = w > h;
        for (let g = 0; g < 5; g++) {
          const t = 3 + hash(n * 11 + g) * ((along ? h : w) - 6);
          if (along) ctx.fillRect(x + ox + 2, y + oy + t, w - 4, 1);
          else ctx.fillRect(x + ox + t, y + oy + 2, 1, h - 4);
        }
      }
    }
  };
  for (let s = -3; s <= 3; s++) {
    for (let k = -10; k <= 10; k++) {
      const x = k * W + s * L;
      const y = k * W - s * L;
      if (x > size + L || y > size + L || x < -2 * L || y < -2 * L) continue;
      plank(x, y, L, W);
      plank(x, y + W, W, L);
    }
  }
  herringbone = new CanvasTexture(canvas);
  herringbone.colorSpace = SRGBColorSpace;
  herringbone.wrapS = RepeatWrapping;
  herringbone.wrapT = RepeatWrapping;
  herringbone.anisotropy = 8;
  return herringbone;
}

const herringboneCache = new Map<string, MeshStandardMaterial>();

/** Herringbone oak for a floor patch this size, metres. Reusable for any room. */
export function herringboneFloor(width: number, depth: number): MeshStandardMaterial {
  const key = `${width.toFixed(2)}|${depth.toFixed(2)}`;
  let material = herringboneCache.get(key);
  if (!material) {
    const base = herringboneTexture();
    const map = base?.clone() ?? null;
    const tile = HERRINGBONE_PLANK * 8;
    map?.repeat.set(width / tile, depth / tile);
    material = new MeshStandardMaterial({ color: '#ffffff', map, roughness: 0.42, metalness: 0 });
    if (!map) material.color.set('#a5764b');
    herringboneCache.set(key, material);
  }
  return material;
}

export function rugMaterial(
  theme: FloorTheme,
  width: number,
  depth: number,
): MeshStandardMaterial {
  return carpetMaterial(theme.scene.rug, width, depth);
}

let streaks: CanvasTexture | null | undefined;

/** Streaked carpet tile pattern (photo 1): grey with long charcoal and pale flecks running one way. One repeat is 1 m. */
function streakTexture(): CanvasTexture | null {
  if (streaks !== undefined) return streaks;
  const made = canvas2d(256, 256);
  if (!made) return (streaks = null);
  const [canvas, ctx] = made;
  ctx.fillStyle = '#5f6266';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const dark = hash(i + 501) < 0.55;
    ctx.fillStyle = dark
      ? `rgba(52,54,58,${String(0.25 + hash(i + 7) * 0.35)})`
      : `rgba(168,170,173,${String(0.2 + hash(i + 9) * 0.35)})`;
    const x = Math.floor(hash(i + 1) * 256);
    const y = Math.floor(hash(i + 2) * 256);
    const len = 20 + Math.floor(hash(i + 3) * 70);
    ctx.fillRect(x, y, len, 1 + Math.floor(hash(i + 4) * 2));
    if (x + len > 256) ctx.fillRect(x - 256, y, len, 1);
  }
  streaks = new CanvasTexture(canvas);
  streaks.colorSpace = SRGBColorSpace;
  streaks.wrapS = RepeatWrapping;
  streaks.wrapT = RepeatWrapping;
  streaks.anisotropy = 8;
  return streaks;
}

const streakCache = new Map<string, MeshStandardMaterial>();

/** Streaked grey carpet for one rug size, with the loop-pile normals of the plain carpet. */
export function streakedCarpet(
  width: number,
  depth: number,
): MeshStandardMaterial {
  const key = `${width.toFixed(2)}|${depth.toFixed(2)}`;
  let material = streakCache.get(key);
  if (!material) {
    const base = streakTexture();
    const { normalMap } = surfaceMaps(SURFACE_SETS.carpet, width, depth);
    const map = base?.clone() ?? null;
    map?.repeat.set(width, depth);
    material = new MeshStandardMaterial({
      color: '#ffffff',
      map,
      normalMap,
      roughness: 0.95,
      metalness: 0,
    });
    if (!map) material.color.set('#6e7175');
    streakCache.set(key, material);
  }
  return material;
}

/** Carpet in any colour, for one rug size. */
export function carpetMaterial(
  color: string,
  width: number,
  depth: number,
): MeshStandardMaterial {
  const key = `${color}|${width.toFixed(2)}|${depth.toFixed(2)}`;
  let material = rugCache.get(key);
  if (!material) {
    material = textured(color, SURFACE_SETS.carpet, width, depth, 1);
    rugCache.set(key, material);
  }
  return material;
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

let contact: MeshBasicMaterial | undefined;

/**
 * A soft dark pool on the floor under furniture: cheap ambient occlusion, so
 * desks and chairs sit on the floor instead of floating. Unlit and never
 * shadowed, one instanced draw for the whole floor.
 */
export function contactShadowMaterial(): MeshBasicMaterial {
  if (!contact) {
    const made = canvas2d(64, 64);
    let map: CanvasTexture | null = null;
    if (made) {
      const [canvas, ctx] = made;
      // A soft, slightly square pool: darkest in the middle, gone at the edges.
      const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
      g.addColorStop(0, 'rgba(0,0,0,0.55)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      map = new CanvasTexture(canvas);
    }
    contact = new MeshBasicMaterial({ color: '#ffffff', map, transparent: true, depthWrite: false, toneMapped: false });
  }
  return contact;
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

/**
 * A bushy houseplant: sixteen long, narrow leaves arching out and up
 * from the soil, merged into one geometry so a plant is one draw call.
 * Fits a unit-tall, unit-wide box above the origin. Deterministic.
 */
function foliageGeometry(): BufferGeometry {
  const leaves: BufferGeometry[] = [];
  const count = 16;
  for (let i = 0; i < count; i++) {
    const turn = i * 2.39996; // golden angle, so leaves never line up
    const tilt = 0.25 + hash(i + 11) * 0.75; // 0 = straight up
    const length = 0.45 + hash(i + 23) * 0.35;
    const leaf = new SphereGeometry(0.5, 6, 3);
    leaf.scale(0.13, 0.025, length); // a long, flat ellipsoid along z
    leaf.translate(0, 0, length / 2); // base at the origin
    leaf.rotateX(-(Math.PI / 2 - tilt)); // arch up from horizontal
    leaf.rotateY(turn);
    leaf.translate(0, 0.08 + hash(i + 37) * 0.1, 0);
    leaves.push(leaf);
  }
  const merged = mergeGeometries(leaves);
  leaves.forEach((l) => { l.dispose(); });
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (box) {
    const height = box.max.y - box.min.y;
    const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    merged.translate(0, -box.min.y, 0);
    merged.scale(1 / width, 1 / height, 1 / width);
  }
  return merged;
}

export const GEOMETRIES = {
  /** 1×1×1 box; meshes scale it to size. */
  box: new BoxGeometry(1, 1, 1),
  /** 1×1 plane lying flat after a -90° x rotation. */
  plane: new PlaneGeometry(1, 1),
  /** Unit-height cylinder, radius 0.5. */
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 16),
  /** Smooth cylinder, radius 0.5, height 1, for big round tops and rugs seen up close. */
  disc: new CylinderGeometry(0.5, 0.5, 1, 48),
  /** 1×1×1 box with softened edges, for cushions, tops, and casings. */
  rounded: new RoundedBoxGeometry(1, 1, 1, 1, 0.12),
  /** Irregular rounded lump, radius 0.5: hedges, tree crowns, soil. */
  blob: new IcosahedronGeometry(0.5, 1),
  /** A houseplant's leaves, unit wide and tall, sitting on the origin. */
  foliage: foliageGeometry(),
  sphere: new SphereGeometry(0.5, 16, 12),
  /** Low-poly sphere, radius 0.5, for small round parts seen from afar (casters, knobs). */
  pebble: new SphereGeometry(0.5, 8, 5),
  ...workstationGeometries(),
  ...upholsteryGeometries(),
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

// ---------------------------------------------------------------------------
// Workstations: the same on every floor, apart from the chair's upholstery.

let meshWeave: CanvasTexture | null | undefined;

/** Chair-back mesh: a fine weave, white so the upholstery colour tints it. UVs are in metres, so one repeat is 2.5 cm. */
function meshTexture(): CanvasTexture | null {
  if (meshWeave !== undefined) return meshWeave;
  const made = canvas2d(32, 32);
  if (!made) return (meshWeave = null);
  const [canvas, ctx] = made;
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#8a8a8a';
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) ctx.fillRect(i * 8 + 2, j * 8 + 2, 5, 5);
  }
  meshWeave = new CanvasTexture(canvas);
  meshWeave.colorSpace = SRGBColorSpace;
  meshWeave.wrapS = RepeatWrapping;
  meshWeave.wrapT = RepeatWrapping;
  meshWeave.repeat.set(40, 40);
  meshWeave.anisotropy = 8;
  return meshWeave;
}

let keyCaps: CanvasTexture | null | undefined;

/** Key caps: six rows of dark keys with a space bar, on a 0.395 × 0.105 m field. */
function keyTexture(): CanvasTexture | null {
  if (keyCaps !== undefined) return keyCaps;
  const made = canvas2d(256, 64);
  if (!made) return (keyCaps = null);
  const [canvas, ctx] = made;
  ctx.fillStyle = '#b9bcc0';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#2a2b2f';
  const rows = [14, 14, 13, 12, 11, 0];
  rows.forEach((count, r) => {
    const y = 2 + r * 10.3;
    if (count === 0) {
      ctx.fillRect(4, y, 40, 8);
      ctx.fillRect(48, y, 120, 8);
      ctx.fillRect(172, y, 80, 8);
      return;
    }
    const w = (252 - count * 2) / count;
    for (let k = 0; k < count; k++) ctx.fillRect(3 + k * (w + 2), y, w, 8);
  });
  keyCaps = new CanvasTexture(canvas);
  keyCaps.colorSpace = SRGBColorSpace;
  // ExtrudeGeometry UVs are in metres, centred on the field.
  keyCaps.repeat.set(1 / 0.395, 1 / 0.105);
  keyCaps.offset.set(0.5, 0.5);
  keyCaps.anisotropy = 8;
  return keyCaps;
}

/** Monitors, keyboards, desk frames, and chair hardware: one set for every floor. */
export const WORKSTATION = {
  aluminium: surface('#c4c7cc', 'metal'),
  bezel: surface('#141518', 'plastic'),
  white: surface('#f1f0ed', 'plastic'),
  /** White powder-coated steel for desk frames. */
  frame: surface('#e9e8e4', 'satin'),
  black: surface('#232428', 'satin'),
  keys: new MeshStandardMaterial({ color: '#ffffff', map: keyTexture(), roughness: 0.55, metalness: 0.1 }),
};

/** Task-chair upholstery: light grey mesh (style guide v4, photo 1). More entries take turns desk by desk, at a batch each. */
export const CHAIR_COLORS = ['#d7d8d9'] as const;

interface ChairSet {
  mesh: MeshStandardMaterial;
  seat: MeshStandardMaterial;
  black: MeshStandardMaterial;
}
const chairCache = new Map<string, ChairSet>();

/**
 * Chair materials. With no `tone` the chair is upholstered in the floor's
 * fabric; a tone picks one of `CHAIR_COLORS` for both seat and mesh back.
 */
export function workstationMaterials(materials: ThemeMaterials, tone?: number) {
  const color =
    tone === undefined
      ? '#' + new Color(materials.fabric.color).getHexString()
      : (CHAIR_COLORS[tone % CHAIR_COLORS.length] ?? CHAIR_COLORS[0]);
  let set = chairCache.get(color);
  if (!set) {
    set = {
      mesh: new MeshStandardMaterial({
        color,
        map: meshTexture(),
        roughness: 0.8,
        metalness: 0,
      }),
      seat: surface(color, 'fabric'),
      black: WORKSTATION.black,
    };
    chairCache.set(color, set);
  }
  return set;
}
