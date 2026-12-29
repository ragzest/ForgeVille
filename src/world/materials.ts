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

function buildThemeMaterials(theme: FloorTheme) {
  const c = theme.scene;
  const concrete = theme.flooring === 'concrete';
  const floor = textured(c.floor, concrete ? SURFACE_SETS.concrete : SURFACE_SETS.woodFloor, FLOOR.width, FLOOR.depth, concrete ? 0.8 : 0.7);
  return {
    floor,
    wall: surface(c.wall),
    wallStripe: surface(c.wallStripe, 'satin'),
    /** The lift wall: a deep, muted shade of the floor's accent. */
    accentWall: surface('#' + new Color(theme.accent).lerp(new Color('#2c2e33'), 0.78).getHexString()),
    finish: {
      slatPanel: (width: number, height: number) => slatPanel(theme, width, height),
      felt: surface('#' + new Color(c.wall).lerp(new Color('#4b4d52'), 0.75).getHexString(), 'fabric'),
      feltAlt: surface('#' + new Color(theme.accent).lerp(new Color('#3a3d44'), 0.65).getHexString(), 'fabric'),
    },
    skirting: surface(c.skirting, 'satin'),
    // Ceilings catch light bounced up off the floor and desks; a faint glow stands in for it.
    ceiling: new MeshStandardMaterial({
      color: c.ceiling,
      map: ceilingTiles(),
      roughness: 0.95,
      metalness: 0,
      emissive: c.ceiling,
      emissiveIntensity: theme.sky.lampsOn ? 0.2 : 0.3,
    }),
    lamp: glow(c.lamp),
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

/** Size of one suspended-ceiling tile, in metres. */
export const CEILING_TILE = 0.6;

let tiles: CanvasTexture | null | undefined;

/** Pixels per tile in the ceiling texture. */
const TILE_PX = 128;

/**
 * Suspended-ceiling tiles: mineral-fibre board in a white T-bar grid. The texture
 * holds 2 × 2 tiles, each a touch different in tone, so the grid doesn't look
 * stamped; each tile has a soft shadow line where it sits up inside the bar.
 */
function ceilingTiles(): CanvasTexture | null {
  if (tiles !== undefined) return tiles;
  const size = TILE_PX * 2;
  const made = canvas2d(size, size);
  if (!made) return (tiles = null);
  const [canvas, ctx] = made;
  for (let t = 0; t < 4; t++) {
    const ox = (t % 2) * TILE_PX;
    const oy = Math.floor(t / 2) * TILE_PX;
    const tone = 244 + Math.round(hash(t + 40) * 8);
    ctx.fillStyle = `rgb(${String(tone)},${String(tone)},${String(tone - 3)})`;
    ctx.fillRect(ox, oy, TILE_PX, TILE_PX);
    // Fissures and pinholes, like mineral fibre board.
    for (let i = 0; i < 520; i++) {
      const k = t * 1000 + i;
      ctx.fillStyle = `rgba(60,58,52,${String(0.05 + hash(k) * 0.09)})`;
      const w = hash(k + 3) < 0.25 ? 2 + Math.floor(hash(k + 4) * 3) : 1;
      ctx.fillRect(ox + Math.floor(hash(k + 1) * TILE_PX), oy + Math.floor(hash(k + 2) * TILE_PX), w, 1);
    }
    // The tile edge sits in shadow just inside the bar.
    const edge = ctx.createLinearGradient(ox, oy, ox + 6, oy);
    edge.addColorStop(0, 'rgba(0,0,0,0.12)');
    edge.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = edge;
    ctx.fillRect(ox, oy, 6, TILE_PX);
    const top = ctx.createLinearGradient(ox, oy, ox, oy + 6);
    top.addColorStop(0, 'rgba(0,0,0,0.12)');
    top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top;
    ctx.fillRect(ox, oy, TILE_PX, 6);
  }
  // The T-bar grid: a slim white bar with a grey edge.
  for (let i = 0; i <= 2; i++) {
    const at = i * TILE_PX;
    ctx.fillStyle = '#b9b9b6';
    ctx.fillRect(at - 2, 0, 4, size);
    ctx.fillRect(0, at - 2, size, 4);
    ctx.fillStyle = '#f7f7f5';
    ctx.fillRect(at - 1, 0, 2, size);
    ctx.fillRect(0, at - 1, size, 2);
  }
  tiles = new CanvasTexture(canvas);
  tiles.colorSpace = SRGBColorSpace;
  tiles.wrapS = RepeatWrapping;
  tiles.wrapT = RepeatWrapping;
  tiles.repeat.set(FLOOR.width / CEILING_TILE / 2, FLOOR.depth / CEILING_TILE / 2);
  tiles.anisotropy = 8;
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
function slatPanel(theme: FloorTheme, width: number, height: number): MeshStandardMaterial {
  const key = `${theme.id}|${width.toFixed(2)}|${height.toFixed(2)}`;
  let material = slatPanels.get(key);
  if (!material) {
    const maps = slatTextures(theme.scene.deskTop);
    if (!maps) material = new MeshStandardMaterial({ color: theme.scene.deskTop, roughness: 0.6 });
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
export function rugMaterial(theme: FloorTheme, width: number, depth: number): MeshStandardMaterial {
  const key = `${theme.id}|${width.toFixed(2)}|${depth.toFixed(2)}`;
  let material = rugCache.get(key);
  if (!material) {
    material = textured(theme.scene.rug, SURFACE_SETS.carpet, width, depth, 1);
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

/** Chair-back mesh: a fine dark weave. UVs are in metres, so one repeat is 2.5 cm. */
function meshTexture(): CanvasTexture | null {
  if (meshWeave !== undefined) return meshWeave;
  const made = canvas2d(32, 32);
  if (!made) return (meshWeave = null);
  const [canvas, ctx] = made;
  ctx.fillStyle = '#6a6c70';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#1c1d20';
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

const chairCache = new WeakMap<ThemeMaterials, { mesh: MeshStandardMaterial; seat: MeshStandardMaterial; black: MeshStandardMaterial }>();

/** A floor's chair upholstery: graphite mesh back, a seat in the floor's fabric toned toward graphite. */
export function workstationMaterials(materials: ThemeMaterials) {
  let set = chairCache.get(materials);
  if (!set) {
    const seat = new Color(materials.fabric.color).lerp(new Color('#38393d'), 0.5);
    set = {
      mesh: new MeshStandardMaterial({ color: '#ffffff', map: meshTexture(), roughness: 0.8, metalness: 0 }),
      seat: surface('#' + seat.getHexString(), 'fabric'),
      black: WORKSTATION.black,
    };
    chairCache.set(materials, set);
  }
  return set;
}
