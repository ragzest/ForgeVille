import { useMemo } from 'react';
import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { paintBoard, RINGS } from '../../games/darts/board.ts';
import { gameSpot } from '../../games/catalog.ts';
import { useFloorScene } from '../floorScene.ts';
import { interactProps } from '../interactable.ts';
import { GEOMETRIES, surface } from '../materials.ts';
import { Solid } from '../Solid.tsx';

/** Crumpled sheets that missed, lying around the bin. */
const MISSES: readonly [number, number][] = [
  [0.32, 0.18],
  [-0.27, 0.31],
  [0.12, -0.34],
];

/** A mesh office bin with a few misses on the floor: walk up and press E to play paper toss. */
function PaperTossBin() {
  const spot = gameSpot('game:paper-toss');
  const { interactive } = useFloorScene();
  const { x, z } = spot.footprint.center;
  const metal = surface('#3a3e43', 'metal');
  const paper = surface('#f1efe9', 'matte');
  return (
    <group position={[x, 0, z]} {...(interactive ? interactProps({ id: spot.id, label: spot.label }) : {})}>
      {/* Tapered body: a cylinder slightly wider at the top, open dark inside. */}
      <mesh geometry={GEOMETRIES.cylinder} material={metal} position={[0, 0.18, 0]} scale={[0.32, 0.36, 0.32]} castShadow receiveShadow />
      <Solid geometry="cylinder" material={surface('#141618', 'matte')} position={[0, 0.361, 0]} scale={[0.29, 0.002, 0.29]} castShadow={false} />
      <mesh geometry={GEOMETRIES.ring} material={surface('#9aa1a8', 'metal')} position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.4, 0.4, 0.25]} />
      {/* Paper peeking over the rim. */}
      <Solid geometry="blob" material={paper} position={[0.04, 0.34, -0.03]} scale={[0.1, 0.09, 0.1]} castShadow={false} />
      {MISSES.map(([mx, mz]) => (
        <Solid key={String(mx)} geometry="blob" material={paper} position={[mx, 0.04, mz]} scale={[0.08, 0.07, 0.08]} castShadow={false} />
      ))}
    </group>
  );
}

/** The board face, painted once into a small texture. */
function useBoardMaterial(): MeshStandardMaterial | null {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, 0, 512, 512);
    paintBoard(ctx, 256, 256, 256 / RINGS.board);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return new MeshStandardMaterial({ map: texture, roughness: 0.85, metalness: 0 });
  }, []);
}

/** Board height to the bull, and its distance from the throw line, as in the real game. */
const BULL_HEIGHT = 1.73;
const OCHE = 2.37;

/** A dartboard in an open wooden cabinet on the east wall, with a throw line on the floor. */
function Dartboard() {
  const spot = gameSpot('game:darts');
  const { interactive } = useFloorScene();
  const face = useBoardMaterial();
  const wood = surface('#5a3822', 'satin');
  const inside = surface('#2a1a10', 'matte');
  const wallX = 12 - 0.02;
  const z = spot.footprint.center.z;
  const size = (RINGS.board * 2) / 1000;
  return (
    <group {...(interactive ? interactProps({ id: spot.id, label: spot.label }) : {})}>
      <group position={[wallX, BULL_HEIGHT, z]} rotation={[0, -Math.PI / 2, 0]}>
        {/* Cabinet back and frame, then the open doors on either side. */}
        <Solid material={inside} position={[0, 0, 0.02]} scale={[0.62, 0.62, 0.04]} />
        <Solid material={wood} position={[0, 0.3, 0.06]} scale={[0.64, 0.04, 0.1]} />
        <Solid material={wood} position={[0, -0.3, 0.06]} scale={[0.64, 0.04, 0.1]} />
        <Solid material={wood} position={[0.3, 0, 0.06]} scale={[0.04, 0.64, 0.1]} />
        <Solid material={wood} position={[-0.3, 0, 0.06]} scale={[0.04, 0.64, 0.1]} />
        <Solid material={wood} position={[0.62, 0, 0.02]} scale={[0.3, 0.64, 0.025]} />
        <Solid material={wood} position={[-0.62, 0, 0.02]} scale={[0.3, 0.64, 0.025]} />
        {/* Chalkboard on the left door. */}
        <Solid material={surface('#1f2422', 'matte')} position={[-0.62, 0, 0.034]} scale={[0.25, 0.56, 0.004]} castShadow={false} />
        {face && <mesh geometry={GEOMETRIES.plane} material={face} position={[0, 0, 0.055]} scale={[size, size, 1]} />}
      </group>
      {/* Throw line. */}
      <Solid material={surface('#d9d4c7', 'satin')} position={[wallX - OCHE, 0.005, z]} scale={[0.05, 0.01, 0.6]} castShadow={false} />
    </group>
  );
}

/** Every mini-game's prop in the room. */
export function GameProps() {
  return (
    <>
      <PaperTossBin />
      <Dartboard />
    </>
  );
}
