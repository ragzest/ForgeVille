import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { DoubleSide, Matrix4, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader, type InstancedMesh, type Texture } from 'three';
import { useFloorScene } from './floorScene.ts';
import { TREE_SPECIES, billboardMatrix, plantRing, treeUrl, type PlantedTree } from './trees.ts';

/** A unit quad standing on its bottom edge. */
const QUAD = new PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** One texture per species, cut into one view per frame. Clones share the image, so each strip uploads once. */
function useSpeciesFrames(): Texture[][] {
  const frames = useMemo(() => {
    const loader = new TextureLoader();
    return TREE_SPECIES.map((species) => {
      const views: Texture[] = [];
      const base = loader.load(treeUrl(species, import.meta.env.BASE_URL), () => {
        views.forEach((v) => {
          v.needsUpdate = true;
        });
      });
      base.colorSpace = SRGBColorSpace;
      for (let f = 0; f < species.frames; f++) {
        const view = base.clone();
        view.repeat.set(1 / species.frames, 1);
        view.offset.set(f / species.frames, 0);
        views.push(view);
      }
      return views;
    });
  }, []);
  useEffect(
    () => () => {
      frames.flat().forEach((t) => {
        t.dispose();
      });
    },
    [frames],
  );
  return frames;
}

function TreeGroup({ trees, texture, groundY, shade }: { trees: readonly PlantedTree[]; texture: Texture; groundY: number; shade: number }) {
  const ref = useRef<InstancedMesh>(null);
  const material = useMemo(
    // Baked under daylight and tone mapped already: unlit, alpha-tested, faded by fog.
    () => new MeshBasicMaterial({ map: texture, alphaTest: 0.45, alphaToCoverage: true, side: DoubleSide, toneMapped: false }),
    [texture],
  );
  useEffect(() => {
    material.color.setScalar(shade * 1.15);
  }, [material, shade]);
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  const last = useRef({ x: NaN, z: NaN });
  const m = useMemo(() => new Matrix4(), []);
  const face = (eye: { x: number; z: number }) => {
    const mesh = ref.current;
    if (!mesh) return;
    trees.forEach((tree, i) => {
      mesh.setMatrixAt(i, billboardMatrix(tree, groundY, eye, m));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  useLayoutEffect(() => {
    face({ x: 0, z: 0 });
    ref.current?.computeBoundingSphere();
    last.current = { x: NaN, z: NaN };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trees, groundY]);
  useFrame(({ camera }) => {
    const { x, z } = camera.position;
    if (Math.abs(x - last.current.x) + Math.abs(z - last.current.z) < 0.05) return;
    last.current = { x, z };
    face({ x, z });
  });
  return <instancedMesh ref={ref} args={[QUAD, material, trees.length]} frustumCulled={false} />;
}

/**
 * Real trees round the building, as camera-facing billboards (`trees.ts`).
 * `y` is the ground level relative to this floor.
 */
export function StreetTrees({ y, trees: planted }: { y: number; trees?: readonly PlantedTree[] }) {
  const { sky } = useFloorScene();
  const frames = useSpeciesFrames();
  const trees = useMemo(() => planted ?? plantRing(34, 26, 38), [planted]);
  const groups = useMemo(() => {
    const out: { key: string; species: number; frame: number; trees: PlantedTree[] }[] = [];
    for (const tree of trees) {
      const key = `${String(tree.species)}:${String(tree.frame)}`;
      let group = out.find((g) => g.key === key);
      if (!group) {
        group = { key, species: tree.species, frame: tree.frame, trees: [] };
        out.push(group);
      }
      group.trees.push(tree);
    }
    return out;
  }, [trees]);
  // Billboards are unlit, so night dims them by hand, like the ground.
  const shade = Math.max(0.12, sky.outdoorShade);
  return (
    <group name="trees">
      {groups.map((g) => {
        const texture = frames[g.species]?.[g.frame];
        return texture ? <TreeGroup key={g.key} trees={g.trees} texture={texture} groundY={y} shade={shade} /> : null;
      })}
    </group>
  );
}
