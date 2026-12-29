import type { Material, Object3D } from 'three';

/**
 * Material types the physically based office may use. Solids are standard
 * (or physical) materials, screens and glows are basic (unlit), and the sky
 * dome is a shader. Anything else (a leftover `MeshToonMaterial`, or a
 * Lambert or Phong material from a helper) ignores the environment light and
 * looks flat beside the rest, so the audit reports it.
 */
export const ALLOWED_MATERIALS: ReadonlySet<string> = new Set([
  'MeshStandardMaterial',
  'MeshPhysicalMaterial',
  'MeshBasicMaterial',
  'ShaderMaterial',
  'PointsMaterial',
  'SpriteMaterial',
  'LineBasicMaterial',
]);

/** Names of the objects in the tree that use a material outside the allowed set, with its type. */
export function strayMaterials(root: Object3D): string[] {
  const stray: string[] = [];
  root.traverse((object) => {
    const raw = (object as Object3D & { material?: Material | Material[] }).material;
    if (!raw) return;
    for (const material of Array.isArray(raw) ? raw : [raw]) {
      if (!ALLOWED_MATERIALS.has(material.type)) stray.push(`${object.name || object.type}: ${material.type}`);
    }
  });
  return stray;
}
