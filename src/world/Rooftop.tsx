import { useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, InstancedMesh, Matrix4, Quaternion, Vector3, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, RepeatWrapping, SRGBColorSpace, type Mesh, type Texture } from 'three';
import { LiftBank } from './Architecture.tsx';
import { Cove } from './CoveStrip.tsx';
import { assetUrl } from './assets.ts';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel } from './lounge.ts';
import { PottedPlants } from './PottedPlants.tsx';
import { PLANT_MODELS } from './plants.ts';
import { useSceneQuality } from './qualityContext.ts';
import { STOREY_HEIGHT } from './building.ts';
import { useFloorScene } from './floorScene.ts';
import { glowLayerWhen } from './glow.ts';
import { FLOOR, LIFT_BANK, LIFT_CAR, LIFT_DOOR, LIFT_DOORS_X, WALL } from './layout.ts';
import { GEOMETRIES, glow, surface } from './materials.ts';
import {
  BALUSTRADE_HEIGHT,
  BAR,
  BAR_STOOLS,
  FIRE_TABLE,
  LOUNGE_CHAIRS,
  LOUNGE_SOFA,
  LOUNGER,
  LOUNGERS,
  PARASOLS,
  PERGOLA,
  DINING_SETS,
  PLANTERS,
  ROOF_PLANTS,
  POOL,
  POOL_COPING,
  STRING_LIGHTS,
  type Rect,
} from './rooftop.ts';
import { Solid, type Vec3 } from './Solid.tsx';

/**
 * The rooftop terrace: a timber deck in the open air, a frameless glass
 * balustrade, an infinity pool whose north edge spills towards the skyline,
 * loungers and parasols, an outdoor lounge round a fire table, and a bar under
 * a pergola. The lift core rises out of the south edge. String lights and the
 * pool's underwater light come on with the lamps at night.
 *
 * Built from the shared unit geometries; the only per-frame work is the
 * water's drifting ripples and the fire's flicker.
 */

const HW = FLOOR.width / 2;
const HD = FLOOR.depth / 2;

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? [canvas, ctx] : null;
}

/** Hardwood deck boards, 14 cm wide with dark gaps and slight colour variation. */
function deckTexture(): Texture | null {
  const made = canvas2d(256, 256);
  if (!made) return null;
  const [canvas, ctx] = made;
  const boards = 8;
  for (let i = 0; i < boards; i++) {
    const shade = 0.88 + ((Math.sin(i * 91.7) * 43758.5453) % 1) * 0.12;
    const r = Math.round(150 * shade);
    const g = Math.round(112 * shade);
    const b = Math.round(78 * shade);
    ctx.fillStyle = `rgb(${String(r)},${String(g)},${String(b)})`;
    ctx.fillRect(0, (i * 256) / boards, 256, 256 / boards);
    ctx.fillStyle = 'rgba(40,26,16,0.85)';
    ctx.fillRect(0, ((i + 1) * 256) / boards - 3, 256, 3);
    // Grain streaks.
    ctx.fillStyle = 'rgba(60,40,24,0.12)';
    for (let s = 0; s < 6; s++) ctx.fillRect(0, (i * 256) / boards + 4 + s * 4, 256, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // 8 boards per texture repeat, 14 cm each.
  texture.repeat.set(FLOOR.width / 1.12, FLOOR.depth / 1.12);
  return texture;
}

/** Soft ripples for the water surface, as a tiling normal map. */
function rippleTexture(): Texture | null {
  const size = 128;
  const made = canvas2d(size, size);
  if (!made) return null;
  const [canvas, ctx] = made;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const dx = Math.cos(u * 3 + v) * 0.5 + Math.cos(u * 5 - v * 2) * 0.3;
      const dy = Math.cos(v * 4 - u) * 0.5 + Math.cos(v * 2 + u * 3) * 0.3;
      const i = (y * size + x) * 4;
      image.data[i] = Math.round(128 + dx * 40);
      image.data[i + 1] = Math.round(128 + dy * 40);
      image.data[i + 2] = 255;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(4, 1);
  return texture;
}

const ripples = rippleTexture();

const ROOF_MATERIALS = {
  deck: new MeshStandardMaterial({ color: '#ffffff', map: deckTexture(), roughness: 0.75, metalness: 0 }),
  stone: surface('#8E8A85', 'satin'),
  darkStone: surface('#3a3c40', 'satin'),
  concrete: surface('#3A3B3E', 'matte'),
  facade: surface('#5d6670', 'satin'),
  poolTile: surface('#7cc8de', 'gloss'),
  water: new MeshPhysicalMaterial({
    color: '#2a9cc4',
    roughness: 0.04,
    metalness: 0,
    normalMap: ripples,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  }),
  glass: new MeshPhysicalMaterial({ color: '#dfeef2', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }),
  aluminium: surface('#9aa0a6', 'metal'),
  frame: surface('#151619', 'satin'),
  cushion: surface('#9C8670', 'fabric'),
  sofa: surface('#71818D', 'fabric'),
  canopy: surface('#B59C82', 'fabric'),
  teak: surface('#8a6440', 'satin'),
  walnut: surface('#6B4A33', 'satin'),
  leaf: surface('#4f7a3d', 'matte'),
  leafDark: surface('#36592b', 'matte'),
  soil: surface('#3b2f25', 'matte'),
  wire: surface('#1d1d1f', 'matte'),
  bulbOff: surface('#e9e2cf', 'gloss'),
  bulbOn: glow('#ffd68a'),
  fire: glow('#ff9a3d'),
  poolLight: glow('#9fe6ff'),
} as const;

const at = (r: Rect, y: number, height: number): { position: Vec3; scale: Vec3 } => ({
  position: [r.center.x, y + height / 2, r.center.z],
  scale: [r.width, height, r.depth],
});

/** Timber deck over the whole roof, the slab edge under it, and the building's mass below. */
function Deck() {
  const { floor } = useFloorScene();
  const below = Math.max(STOREY_HEIGHT, floor.level * STOREY_HEIGHT);
  return (
    <group name="roof-deck">
      <mesh geometry={GEOMETRIES.plane} material={ROOF_MATERIALS.deck} rotation-x={-Math.PI / 2} scale={[FLOOR.width, FLOOR.depth, 1]} receiveShadow />
      <Solid material={ROOF_MATERIALS.concrete} position={[0, -0.27, 0]} scale={[FLOOR.width + 0.5, 0.5, FLOOR.depth + 0.5]} castShadow={false} />
      {/* The tower under the terrace, so looking over the edge shows a building, not a void. */}
      <Solid material={ROOF_MATERIALS.facade} position={[0, -0.5 - below / 2, 0]} scale={[FLOOR.width + 0.3, below, FLOOR.depth + 0.3]} castShadow={false} receiveShadow={false} />
    </group>
  );
}

/** A low concrete upstand with frameless glass on top, all the way round. */
function Balustrade() {
  const runs: { position: Vec3; scale: Vec3 }[] = [
    { position: [0, 0, -HD], scale: [FLOOR.width, 1, 0.12] },
    { position: [0, 0, HD], scale: [FLOOR.width, 1, 0.12] },
    { position: [-HW, 0, 0], scale: [0.12, 1, FLOOR.depth] },
    { position: [HW, 0, 0], scale: [0.12, 1, FLOOR.depth] },
  ];
  return (
    <group name="balustrade">
      {runs.map((r, i) => {
        const [x, , z] = r.position;
        const [w, , d] = r.scale;
        return (
          <group key={i}>
            <Solid material={ROOF_MATERIALS.stone} position={[x, 0.07, z]} scale={[w + 0.12, 0.14, d + 0.12]} castShadow={false} />
            <mesh geometry={GEOMETRIES.box} material={ROOF_MATERIALS.glass} position={[x, 0.14 + BALUSTRADE_HEIGHT / 2, z]} scale={[w, BALUSTRADE_HEIGHT, Math.min(d, 0.02)]} />
            <Solid material={ROOF_MATERIALS.aluminium} position={[x, 0.14 + BALUSTRADE_HEIGHT, z]} scale={[w + 0.04, 0.04, Math.min(d, 0.06) + 0.02]} castShadow={false} />
          </group>
        );
      })}
    </group>
  );
}

/** The lift and stair core rising out of the south edge: concrete walls round the lift cars. */
function LiftCore() {
  const z0 = HD;
  const back = HD + WALL.thickness + LIFT_CAR.depth + 0.15;
  const minX = LIFT_BANK.center - LIFT_BANK.width / 2 - 0.15;
  const maxX = LIFT_BANK.center + LIFT_BANK.width / 2 + 0.15;
  const height = 3.3;
  const t = WALL.thickness;
  const [a = 0, b = 0] = LIFT_DOORS_X;
  const W = LIFT_DOOR.width;
  // Front wall pieces round the two door openings.
  const front = [
    [minX, a - W / 2],
    [a + W / 2, b - W / 2],
    [b + W / 2, maxX],
  ].map(([from = 0, to = 0]) => ({ position: [(from + to) / 2, LIFT_DOOR.height / 2, z0 + t / 2] as Vec3, scale: [to - from, LIFT_DOOR.height, t] as Vec3 }));
  return (
    <group name="lift-core">
      {front.map((p, i) => (
        <Solid key={i} material={ROOF_MATERIALS.concrete} {...p} />
      ))}
      <Solid material={ROOF_MATERIALS.concrete} position={[(minX + maxX) / 2, (LIFT_DOOR.height + height) / 2, z0 + t / 2]} scale={[maxX - minX, height - LIFT_DOOR.height, t]} />
      <Solid material={ROOF_MATERIALS.concrete} position={[minX - t / 2, height / 2, (z0 + back) / 2]} scale={[t, height, back - z0]} />
      <Solid material={ROOF_MATERIALS.concrete} position={[maxX + t / 2, height / 2, (z0 + back) / 2]} scale={[t, height, back - z0]} />
      <Solid material={ROOF_MATERIALS.concrete} position={[(minX + maxX) / 2, height / 2, back + t / 2]} scale={[maxX - minX + 2 * t, height, t]} />
      <Solid material={ROOF_MATERIALS.darkStone} position={[(minX + maxX) / 2, height + 0.08, (z0 + back) / 2]} scale={[maxX - minX + 2 * t + 0.3, 0.16, back - z0 + 0.4]} />
      {/* Walnut slats over the core's face, above the doors and on the piers either side, with a warm strip at the head. */}
      {coreSlats(minX, maxX, height, z0 - 0.035).map((p, i) => (
        <Solid key={i} material={ROOF_MATERIALS.walnut} position={p.position} scale={p.scale} castShadow={false} />
      ))}
      <Cove position={[(minX + maxX) / 2, height - 0.06, z0 - 0.07]} length={maxX - minX} rotationY={Math.PI} wash={0.9} strength={0.3} />
      <LiftBank />
    </group>
  );
}

/** Vertical slats across the core's front, skipping the lift door openings (with their frames). */
function coreSlats(minX: number, maxX: number, height: number, z: number): { position: Vec3; scale: Vec3 }[] {
  const pitch = 0.09;
  const out: { position: Vec3; scale: Vec3 }[] = [];
  const doors = LIFT_DOORS_X.map((x) => [x - LIFT_DOOR.width / 2 - 0.12, x + LIFT_DOOR.width / 2 + 0.12] as const);
  for (let x = minX + 0.03; x <= maxX - 0.03; x += pitch) {
    const inDoor = doors.some(([a, b]) => x > a && x < b);
    const bottom = inDoor ? LIFT_DOOR.height + 0.12 : 0;
    out.push({ position: [x, (bottom + height) / 2, z], scale: [0.04, height - bottom, 0.045] });
  }
  return out;
}

/** Raised infinity pool: tiled basin, stone coping on three sides, water to the brim on the city side. */
function InfinityPool() {
  const { sky } = useFloorScene();
  const water = useRef<Mesh>(null);
  useFrame((_, dt) => {
    // Ripples drift slowly towards the vanishing edge.
    if (ripples) ripples.offset.y += dt * 0.03;
    if (ripples) ripples.offset.x += dt * 0.012;
  });
  const { center, width, depth, rim } = POOL;
  const c = POOL_COPING;
  const north = center.z - depth / 2;
  return (
    <group name="infinity-pool">
      {/* Basin: floor and walls, tiled. */}
      <Solid material={ROOF_MATERIALS.poolTile} position={[center.x, 0.02, center.z]} scale={[width, 0.04, depth]} castShadow={false} />
      {/* Coping on the south, east and west sides; the north wall stops just under the water. */}
      <Solid material={ROOF_MATERIALS.stone} position={[center.x, rim / 2, center.z + depth / 2 + c / 2]} scale={[width + 2 * c, rim, c]} />
      <Solid material={ROOF_MATERIALS.stone} position={[center.x - width / 2 - c / 2, rim / 2, center.z]} scale={[c, rim, depth]} />
      <Solid material={ROOF_MATERIALS.stone} position={[center.x + width / 2 + c / 2, rim / 2, center.z]} scale={[c, rim, depth]} />
      <Solid material={ROOF_MATERIALS.poolTile} position={[center.x, (rim - 0.03) / 2, north - 0.04]} scale={[width, rim - 0.03, 0.08]} castShadow={false} />
      {/* Overflow trough beyond the vanishing edge, dark so the water seems to fall away. */}
      <Solid material={ROOF_MATERIALS.darkStone} position={[center.x, 0.12, north - 0.25]} scale={[width + 2 * c, 0.24, 0.3]} castShadow={false} />
      <mesh ref={water} geometry={GEOMETRIES.plane} material={ROOF_MATERIALS.water} rotation-x={-Math.PI / 2} position={[center.x, rim - 0.02, center.z - 0.02]} scale={[width, depth + 0.06, 1]} />
      {/* Hidden warm light: a strip under the coping's lip on the deck side, washing down the stone. */}
      <Cove position={[center.x, rim - 0.04, center.z + depth / 2 + c + 0.004]} length={width + 2 * c - 0.1} wash={rim - 0.08} strength={0.35} />
      {[-1, 1].map((sx) => (
        <Cove key={sx} position={[center.x + sx * (width / 2 + c + 0.004), rim - 0.04, center.z]} length={depth - 0.1} rotationY={(sx * Math.PI) / 2} wash={rim - 0.08} strength={0.35} />
      ))}
      {/* Underwater lights, on with the lamps. */}
      {sky.lampsOn &&
        [-5, -1, 3].map((dx) => (
          <mesh key={dx} ref={glowLayerWhen(true)} geometry={GEOMETRIES.plane} material={ROOF_MATERIALS.poolLight} position={[center.x + dx, 0.2, center.z + depth / 2 - 0.01]} rotation-y={Math.PI} scale={[0.3, 0.12, 1]} />
        ))}
    </group>
  );
}

/** A teak sun lounger with a white cushion; the backrest is raised at the south end. */
function Lounger({ x, z }: { x: number; z: number }) {
  const { width, depth } = LOUNGER;
  return (
    <group position={[x, 0, z]}>
      <Solid material={ROOF_MATERIALS.teak} position={[0, 0.25, 0.1]} scale={[width, 0.06, depth - 0.2]} />
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => <Solid key={`${String(sx)}${String(sz)}`} material={ROOF_MATERIALS.teak} position={[(sx * (width - 0.08)) / 2, 0.11, (sz * (depth - 0.4)) / 2]} scale={[0.06, 0.22, 0.06]} castShadow={false} />),
      )}
      <Solid material={ROOF_MATERIALS.cushion} position={[0, 0.32, -0.2]} scale={[width - 0.06, 0.08, depth - 0.85]} />
      <Solid material={ROOF_MATERIALS.cushion} position={[0, 0.55, depth / 2 - 0.35]} rotation={[-0.75, 0, 0]} scale={[width - 0.06, 0.08, 0.7]} />
      <Solid material={ROOF_MATERIALS.cushion} position={[0, 0.82, depth / 2 - 0.22]} rotation={[-0.75, 0, 0]} scale={[width - 0.2, 0.1, 0.25]} castShadow={false} />
    </group>
  );
}

function Parasol({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <Solid geometry="cylinder" material={ROOF_MATERIALS.darkStone} position={[0, 0.06, 0]} scale={[0.5, 0.12, 0.5]} castShadow={false} />
      <Solid geometry="cylinder" material={ROOF_MATERIALS.aluminium} position={[0, 1.2, 0]} scale={[0.05, 2.4, 0.05]} />
      <Solid geometry="cone" material={ROOF_MATERIALS.canopy} position={[0, 2.35, 0]} scale={[2.6, 0.45, 2.6]} />
    </group>
  );
}

/** Long sofa, two lounge chairs, and a stone fire table with a flickering flame. */
function Lounge() {
  const { sky } = useFloorScene();
  const flame = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (flame.current) flame.current.scale.y = 0.18 + Math.sin(clock.elapsedTime * 9) * 0.03 + Math.sin(clock.elapsedTime * 13.7) * 0.02;
  });
  const s = LOUNGE_SOFA;
  return (
    <group name="roof-lounge">
      {/* Low, deep modern sofa on a recessed black plinth, with hidden warm light under it. */}
      <Solid material={ROOF_MATERIALS.frame} position={[s.center.x + 0.05, 0.04, s.center.z]} scale={[s.width - 0.2, 0.08, s.depth - 0.2]} castShadow={false} />
      <Solid geometry="rounded" material={ROOF_MATERIALS.sofa} position={[s.center.x + 0.02, 0.22, s.center.z]} scale={[s.width, 0.26, s.depth]} />
      {[-1.45, 0, 1.45].map((dz) => (
        <Solid key={dz} geometry="rounded" material={ROOF_MATERIALS.sofa} position={[s.center.x + 0.08, 0.4, s.center.z + dz]} scale={[s.width - 0.3, 0.12, 1.38]} />
      ))}
      <Solid geometry="rounded" material={ROOF_MATERIALS.sofa} position={[s.center.x - s.width / 2 + 0.13, 0.55, s.center.z]} scale={[0.24, 0.46, s.depth - 0.04]} />
      <Cove position={[s.center.x + s.width / 2 - 0.08, 0.03, s.center.z]} length={s.depth - 0.3} rotationY={Math.PI / 2} wash={0} />
      {LOUNGE_CHAIRS.map((p) => (
        <group key={`${String(p.x)}:${String(p.z)}`} position={[p.x, 0, p.z]}>
          <Solid material={ROOF_MATERIALS.frame} position={[0, 0.03, 0]} scale={[0.64, 0.06, 0.64]} castShadow={false} />
          <Solid geometry="rounded" material={ROOF_MATERIALS.cushion} position={[0, 0.22, 0]} scale={[0.76, 0.3, 0.76]} />
          <Solid geometry="rounded" material={ROOF_MATERIALS.cushion} position={[0.3, 0.48, 0]} rotation={[0, 0, 0.12]} scale={[0.18, 0.44, 0.78]} />
          <Solid geometry="rounded" material={ROOF_MATERIALS.cushion} position={[0, 0.42, -0.31]} scale={[0.66, 0.32, 0.16]} />
          <Solid geometry="rounded" material={ROOF_MATERIALS.cushion} position={[0, 0.42, 0.31]} scale={[0.66, 0.32, 0.16]} />
        </group>
      ))}
      <Solid material={ROOF_MATERIALS.darkStone} {...at(FIRE_TABLE, 0, 0.42)} />
      <Solid material={ROOF_MATERIALS.frame} position={[FIRE_TABLE.center.x, 0.425, FIRE_TABLE.center.z]} scale={[0.3, 0.01, 1.3]} castShadow={false} />
      {sky.lampsOn ? (
        <mesh ref={flame} geometry={GEOMETRIES.box} material={ROOF_MATERIALS.fire} position={[FIRE_TABLE.center.x, 0.5, FIRE_TABLE.center.z]} scale={[0.08, 0.18, 1.2]} />
      ) : null}
    </group>
  );
}

/** Stone-topped bar under a slatted pergola, with three stools. */
function Bar() {
  const slats = Math.round((PERGOLA.maxZ - PERGOLA.minZ) / 0.3);
  const posts: Vec3[] = [
    [PERGOLA.minX, 0, PERGOLA.minZ],
    [PERGOLA.minX, 0, PERGOLA.maxZ],
    [PERGOLA.maxX, 0, PERGOLA.minZ],
    [PERGOLA.maxX, 0, PERGOLA.maxZ],
  ];
  return (
    <group name="roof-bar">
      <Solid material={ROOF_MATERIALS.teak} {...at(BAR, 0, 1.02)} />
      <Solid material={ROOF_MATERIALS.stone} position={[BAR.center.x - 0.05, 1.04, BAR.center.z]} scale={[BAR.width + 0.25, 0.04, BAR.depth + 0.1]} />
      <Solid material={ROOF_MATERIALS.frame} position={[11.6, 0.9, 0]} scale={[0.3, 1.8, 2.6]} />
      {[0.6, 1.0, 1.4].map((y) => (
        <Solid key={y} material={ROOF_MATERIALS.stone} position={[11.42, y, 0]} scale={[0.05, 0.02, 2.4]} castShadow={false} />
      ))}
      {[0.6, 1.0, 1.4].map((y) => (
        <Cove key={`c${String(y)}`} position={[11.44, y - 0.015, 0]} length={2.3} rotationY={-Math.PI / 2} wash={0.3} strength={0.25} />
      ))}
      {/* Hidden warm strip under the bar's stone top. */}
      <Cove position={[BAR.center.x - BAR.width / 2 - 0.08, 0.98, BAR.center.z]} length={BAR.depth - 0.1} rotationY={-Math.PI / 2} wash={0.5} strength={0.3} />
      {BAR_STOOLS.map((p) => (
        <group key={p.z} position={[p.x, 0, p.z]}>
          <Solid geometry="cylinder" material={ROOF_MATERIALS.aluminium} position={[0, 0.38, 0]} scale={[0.05, 0.76, 0.05]} castShadow={false} />
          <Solid geometry="cylinder" material={ROOF_MATERIALS.frame} position={[0, 0.02, 0]} scale={[0.4, 0.04, 0.4]} castShadow={false} />
          <Solid geometry="cylinder" material={ROOF_MATERIALS.teak} position={[0, 0.78, 0]} scale={[0.38, 0.05, 0.38]} />
        </group>
      ))}
      {posts.map((p, i) => (
        <Solid key={i} material={ROOF_MATERIALS.frame} position={[p[0], PERGOLA.height / 2, p[2]]} scale={[0.1, PERGOLA.height, 0.1]} />
      ))}
      {[PERGOLA.minX, PERGOLA.maxX].map((x) => (
        <Solid key={x} material={ROOF_MATERIALS.frame} position={[x, PERGOLA.height, 0]} scale={[0.1, 0.14, PERGOLA.maxZ - PERGOLA.minZ + 0.1]} />
      ))}
      {Array.from({ length: slats + 1 }, (_, i) => (
        <Solid key={i} material={ROOF_MATERIALS.teak} position={[(PERGOLA.minX + PERGOLA.maxX) / 2, PERGOLA.height + 0.1, PERGOLA.minZ + i * 0.3]} scale={[PERGOLA.maxX - PERGOLA.minX + 0.3, 0.06, 0.05]} />
      ))}
    </group>
  );
}

const UP_AXIS = new Vector3(0, 1, 0);

/** How far a plant's pot sinks into a planter, so only the foliage shows above the soil. */
const POT_SINK = 0.55;

/** Long stone planters, densely planted with the real potted-plant models, their pots hidden in the soil. */
function Planters() {
  const { tier } = useSceneQuality();
  const byModel = useMemo(() => {
    const out: Matrix4[][] = [[], []];
    let n = 0;
    for (const p of PLANTERS) {
      const along = p.width > p.depth;
      const length = Math.max(p.width, p.depth);
      const count = Math.max(2, Math.round(length / 0.42));
      for (let t = 0; t < count; t++) {
        const u = -length / 2 + ((t + 0.5) * length) / count;
        const jitter = Math.sin(n * 12.9898) * 0.02;
        const model = n % 2 === 0 ? 0 : 1;
        const scale = model === 0 ? 1.05 + (Math.sin(n * 7.1) + 1) * 0.1 : 1.2 + (Math.sin(n * 3.3) + 1) * 0.1;
        const x = along ? p.center.x + u : p.center.x + jitter;
        const z = along ? p.center.z + jitter : p.center.z + u;
        out[model]?.push(
          new Matrix4().compose(new Vector3(x, 0.56 - POT_SINK * scale, z), new Quaternion().setFromAxisAngle(UP_AXIS, n * 2.399), new Vector3(scale, scale, scale)),
        );
        n++;
      }
    }
    return out;
  }, []);
  return (
    <group name="planters">
      {PLANTERS.map((p, i) => (
        <group key={i}>
          <Solid material={ROOF_MATERIALS.darkStone} {...at(p, 0, 0.55)} />
          <Solid material={ROOF_MATERIALS.soil} position={[p.center.x, 0.56, p.center.z]} scale={[p.width - 0.08, 0.02, p.depth - 0.08]} castShadow={false} />
        </group>
      ))}
      {PLANT_MODELS.map((model, m) => (
        <Suspense key={model.id} fallback={null}>
          <InstancedModel url={assetUrl('plants', model.id)} placements={byModel[m] ?? []} castShadow={tier === 'high'} />
        </Suspense>
      ))}
    </group>
  );
}

/** Festoon lights between two posts over the deck: one instanced mesh, lit at night. */
function StringLights() {
  const { sky } = useFloorScene();
  const { from, to, height, bulbs } = STRING_LIGHTS;
  const mesh = useRef<InstancedMesh>(null);
  const sag = 0.35;
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new Object3D();
    for (let i = 0; i < bulbs; i++) {
      const t = (i + 0.5) / bulbs;
      o.position.set(from.x + (to.x - from.x) * t, height - sag * 4 * t * (1 - t) - 0.06, from.z + (to.z - from.z) * t);
      o.scale.setScalar(0.07);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [from, to, height, bulbs]);
  const segments = 8;
  const wire = useMemo(
    () =>
      Array.from({ length: segments }, (_, i) => {
        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const y = (t: number) => height - sag * 4 * t * (1 - t);
        const x0 = from.x + (to.x - from.x) * t0;
        const x1 = from.x + (to.x - from.x) * t1;
        return { position: [(x0 + x1) / 2, (y(t0) + y(t1)) / 2, from.z] as Vec3, rotation: [0, 0, Math.atan2(y(t1) - y(t0), x1 - x0)] as Vec3, length: Math.hypot(x1 - x0, y(t1) - y(t0)) };
      }),
    [from, to, height],
  );
  return (
    <group name="string-lights">
      {[from, to].map((p) => (
        <Solid key={p.x} geometry="cylinder" material={ROOF_MATERIALS.frame} position={[p.x, height / 2, p.z]} scale={[0.07, height, 0.07]} />
      ))}
      {wire.map((w, i) => (
        <mesh key={i} geometry={GEOMETRIES.box} material={ROOF_MATERIALS.wire} position={w.position} rotation={w.rotation} scale={[w.length, 0.012, 0.012]} />
      ))}
      <instancedMesh
        ref={(m) => {
          mesh.current = m;
          glowLayerWhen(sky.lampsOn)(m);
        }}
        args={[GEOMETRIES.sphere, sky.lampsOn ? ROOF_MATERIALS.bulbOn : ROOF_MATERIALS.bulbOff, bulbs]}
        key={sky.lampsOn ? 'on' : 'off'}
        frustumCulled={false}
      />
    </group>
  );
}

export function Rooftop() {
  const dining = useMemo(() => byModel(DINING_SETS.map((p) => ({ model: 'dining', x: p.x, z: p.z, rotationY: 0 })))[0]?.[1] ?? [], []);
  return (
    <group name="rooftop">
      <Deck />
      <Balustrade />
      <LiftCore />
      <InfinityPool />
      {LOUNGERS.map((p) => (
        <Lounger key={p.x} x={p.x} z={p.z} />
      ))}
      {PARASOLS.map((p) => (
        <Parasol key={p.x} x={p.x} z={p.z} />
      ))}
      <Lounge />
      <Bar />
      <Planters />
      <PottedPlants spots={ROOF_PLANTS} potColor="#2A2A2A" />
      <Suspense fallback={null}>
        <InstancedModel url={assetUrl('furniture', 'outdoor_table_chair_set_01')} placements={dining} />
      </Suspense>
      <StringLights />
    </group>
  );
}
