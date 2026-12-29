import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { BufferGeometry, InstancedMesh, Material, Matrix4, Mesh, MeshStandardMaterial } from 'three';

interface Part {
  readonly geometry: BufferGeometry;
  readonly material: Material;
  /** The mesh's transform inside the model. */
  readonly local: Matrix4;
}

function PartInstances({ part, placements, castShadow }: { part: Part; placements: readonly Matrix4[]; castShadow: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    placements.forEach((m, i) => {
      mesh.setMatrixAt(i, m.clone().multiply(part.local));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [part, placements]);
  return <instancedMesh ref={ref} args={[part.geometry, part.material, placements.length]} castShadow={castShadow} receiveShadow />;
}

/**
 * One GLB model (meshopt-compressed, from `public/assets/`) drawn at every
 * placement as instances: one draw call per mesh of the model, however many
 * copies. Suspends while loading, so wrap it in `<Suspense>`.
 */
/** Material name in the GLB -> a new base colour (sRGB hex). */
export type Recolor = Readonly<Record<string, string>>;

const recolorCache = new Map<string, Material>();

/**
 * The model's own material with its colour texture swapped for a flat colour.
 * Normal and roughness maps stay, so fabric and wood keep their surface.
 */
function recolored(material: Material, color: string, url: string): Material {
  const key = `${url}|${material.name}|${color}`;
  let out = recolorCache.get(key);
  if (!out) {
    const copy = material.clone() as MeshStandardMaterial;
    copy.map = null;
    copy.color.set(color);
    copy.needsUpdate = true;
    out = copy;
    recolorCache.set(key, out);
  }
  return out;
}

export function InstancedModel({
  url,
  placements,
  castShadow = true,
  recolor,
}: {
  url: string;
  placements: readonly Matrix4[];
  castShadow?: boolean;
  /** Optional new colours for some of the model's materials, by material name. */
  recolor?: Recolor | undefined;
}) {
  // Meshopt only; no Draco, so nothing is fetched from a decoder CDN.
  const { scene } = useGLTF(url, false, true);
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const out: Part[] = [];
    scene.traverse((o) => {
      const mesh = o as Partial<Mesh>;
      if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
      const material = mesh.material as Material;
      const color = recolor?.[material.name];
      out.push({ geometry: mesh.geometry, material: color ? recolored(material, color, url) : material, local: o.matrixWorld.clone() });
    });
    return out;
  }, [scene, recolor, url]);
  if (placements.length === 0) return null;
  return (
    <>
      {parts.map((part, i) => (
        <PartInstances key={i} part={part} placements={placements} castShadow={castShadow} />
      ))}
    </>
  );
}
