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

/** A full-size table tennis table, long side east to west, with two bats and a ball on it. */
function TableTennisTable() {
  const spot = gameSpot('game:table-tennis');
  const { interactive } = useFloorScene();
  const { x, z } = spot.footprint.center;
  const length = spot.footprint.width;
  const width = spot.footprint.depth;
  const top = 0.76;
  const blue = surface('#1f4f8a', 'satin');
  const white = surface('#f2f2ee', 'matte');
  const steel = surface('#2b2d31', 'metal');
  return (
    <group position={[x, 0, z]} {...(interactive ? interactProps({ id: spot.id, label: spot.label }) : {})}>
      <Solid material={blue} position={[0, top - 0.015, 0]} scale={[length, 0.03, width]} />
      {/* Edge lines and the centre line. */}
      <Solid material={white} position={[0, top + 0.001, width / 2 - 0.01]} scale={[length, 0.002, 0.02]} castShadow={false} />
      <Solid material={white} position={[0, top + 0.001, -width / 2 + 0.01]} scale={[length, 0.002, 0.02]} castShadow={false} />
      <Solid material={white} position={[length / 2 - 0.01, top + 0.001, 0]} scale={[0.02, 0.002, width]} castShadow={false} />
      <Solid material={white} position={[-length / 2 + 0.01, top + 0.001, 0]} scale={[0.02, 0.002, width]} castShadow={false} />
      <Solid material={white} position={[0, top + 0.001, 0]} scale={[length, 0.002, 0.006]} castShadow={false} />
      {/* Net with its white tape and posts. */}
      <Solid material={surface('#1b1c20', 'fabric')} position={[0, top + 0.076, 0]} scale={[0.006, 0.15, width + 0.3]} castShadow={false} />
      <Solid material={white} position={[0, top + 0.152, 0]} scale={[0.012, 0.012, width + 0.3]} castShadow={false} />
      {/* Legs and a crossbar. */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <Solid key={`${String(sx)}${String(sz)}`} material={steel} position={[sx * (length / 2 - 0.3), (top - 0.03) / 2, sz * (width / 2 - 0.15)]} scale={[0.05, top - 0.03, 0.05]} />
        )),
      )}
      <Solid material={steel} position={[0, 0.35, 0]} scale={[length - 0.6, 0.04, 0.04]} castShadow={false} />
      {/* Bats and a ball left on the table. */}
      <Solid geometry="cylinder" material={surface('#b8262b', 'satin')} position={[-0.6, top + 0.008, 0.25]} scale={[0.15, 0.012, 0.16]} castShadow={false} />
      <Solid material={surface('#7a5a3a', 'satin')} position={[-0.6, top + 0.01, 0.38]} scale={[0.03, 0.02, 0.11]} castShadow={false} />
      <Solid geometry="cylinder" material={surface('#1f1f1f', 'satin')} position={[0.7, top + 0.008, -0.3]} scale={[0.15, 0.012, 0.16]} castShadow={false} />
      <Solid material={surface('#7a5a3a', 'satin')} position={[0.78, top + 0.01, -0.4]} scale={[0.11, 0.02, 0.03]} castShadow={false} />
      <Solid geometry="sphere" material={surface('#f39a3a', 'plastic')} position={[0.2, top + 0.02, 0.1]} scale={[0.04, 0.04, 0.04]} castShadow={false} />
    </group>
  );
}

/** Every mini-game's prop in the room. */
export function GameProps() {
  return (
    <>
      <PaperTossBin />
      <Dartboard />
      <TableTennisTable />
    </>
  );
}
