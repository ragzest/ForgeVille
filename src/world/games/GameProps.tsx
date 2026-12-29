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

/** Every mini-game's prop in the room. */
export function GameProps() {
  return <PaperTossBin />;
}
