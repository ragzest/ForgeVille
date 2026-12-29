import { Color, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from 'three';
import boucleAlbedo from './textures/boucle_albedo.webp';
import boucleNormal from './textures/boucle_normal.webp';
import carpetAlbedo from './textures/carpet_albedo.webp';
import carpetNormal from './textures/carpet_normal.webp';
import concreteAlbedo from './textures/concrete_albedo.webp';
import concreteNormal from './textures/concrete_normal.webp';
import concreteRough from './textures/concrete_rough.webp';
import oakAlbedo from './textures/oak-veneer_albedo.webp';
import woodAlbedo from './textures/wood-floor_albedo.webp';
import woodNormal from './textures/wood-floor_normal.webp';
import woodRough from './textures/wood-floor_rough.webp';

/**
 * Photographic CC0 surface textures (Poly Haven; see `textures/CREDITS.md`).
 * Albedo maps are greyscale detail, normalised to a mid-light grey, so one
 * texture serves every floor: the theme colour tints it. Each set is a few
 * tens of kilobytes and loads only when a floor first uses it.
 */

export interface SurfaceSet {
  readonly albedo: string;
  readonly normal?: string;
  readonly roughness?: string;
  /** Metres of surface one texture repeat covers. */
  readonly size: number;
}

export const SURFACE_SETS = {
  /** Light oak laminate planks. */
  woodFloor: { albedo: woodAlbedo, normal: woodNormal, roughness: woodRough, size: 1.7 },
  /** Worn, polished concrete. */
  concrete: { albedo: concreteAlbedo, normal: concreteNormal, roughness: concreteRough, size: 2.5 },
  /** Loop-pile office carpet. */
  carpet: { albedo: carpetAlbedo, normal: carpetNormal, size: 1 },
  /** Bouclé wool upholstery. */
  boucle: { albedo: boucleAlbedo, normal: boucleNormal, size: 0.6 },
  /** Oak veneer for desk tops and cabinets. */
  oakVeneer: { albedo: oakAlbedo, size: 1.2 },
} as const satisfies Record<string, SurfaceSet>;

export type SurfaceSetName = keyof typeof SURFACE_SETS;

/**
 * The albedo maps average about this bright once decoded to linear light, so
 * a tint is scaled up by its inverse to land on the theme colour.
 */
export const ALBEDO_GAIN = 1.65;

/** The theme colour, brightened to make up for the detail map's grey. */
export function tint(color: string): Color {
  return new Color(color).multiplyScalar(ALBEDO_GAIN);
}

const canLoad = typeof document !== 'undefined' && import.meta.env.MODE !== 'test';
let loader: TextureLoader | null = null;
const sources = new Map<string, Texture>();
const tiled = new Map<string, Texture>();
/** Every copy made from one image, so all of them upload once it arrives. */
const copies = new Map<string, Texture[]>();

/**
 * A texture repeated `rx` × `ry` times, or null where images cannot load
 * (tests). Copies with different repeats share one image and one upload.
 */
export function tiledTexture(url: string, rx: number, ry: number, color = false): Texture | null {
  if (!canLoad) return null;
  const key = `${url}|${rx.toFixed(3)}|${ry.toFixed(3)}`;
  let texture = tiled.get(key);
  if (texture) return texture;
  let source = sources.get(url);
  if (!source) {
    loader ??= new TextureLoader();
    source = loader.load(url, () => {
      for (const copy of copies.get(url) ?? []) copy.needsUpdate = true;
    });
    source.wrapS = RepeatWrapping;
    source.wrapT = RepeatWrapping;
    source.anisotropy = 8;
    if (color) source.colorSpace = SRGBColorSpace;
    sources.set(url, source);
  }
  texture = source.clone();
  texture.repeat.set(rx, ry);
  // A copy made after the image arrived must upload too; earlier copies upload from the load callback.
  // Before then, cloning marked it for upload with no image yet, which logs a
  // warning every frame; clear that mark until the load callback sets it.
  if (source.image) texture.needsUpdate = true;
  else texture.version = 0;
  tiled.set(key, texture);
  copies.set(url, [...(copies.get(url) ?? []), texture]);
  return texture;
}

/** The maps of a set for a surface `width` × `depth` metres. Missing maps are null. */
export function surfaceMaps(set: SurfaceSet, width: number, depth: number) {
  const rx = width / set.size;
  const ry = depth / set.size;
  return {
    map: tiledTexture(set.albedo, rx, ry, true),
    normalMap: set.normal ? tiledTexture(set.normal, rx, ry) : null,
    roughnessMap: set.roughness ? tiledTexture(set.roughness, rx, ry) : null,
  };
}
