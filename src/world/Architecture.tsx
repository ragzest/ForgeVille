import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CanvasTexture, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, type Group, type Texture } from 'three';
import { navigationStore } from '../store/navigation.ts';
import { floorBadge } from './building.ts';
import { interactProps } from './interactable.ts';
import { GLASS_PARTITIONS, LIFT_BANK, LIFT_CAR, LIFT_DOOR, LIFT_DOORS_X, FLOOR, PARTITION, WALL, type GlassPartition } from './layout.ts';
import { GEOMETRIES, glow } from './materials.ts';
import { useFloorScene } from './floorScene.ts';
import { Solid } from './Solid.tsx';
import { liftDoorTarget, stepDoor } from './lifts.ts';

/**
 * Modern office architecture that every floor shares: the lift lobby (a bank
 * of two stainless-steel lifts in a stone portal, with hall lanterns and call
 * buttons) and the glass-walled meeting room and QA lab.
 *
 * Built from the shared unit geometries; the only per-frame work is sliding
 * the lift doors, which reads the camera and never re-renders React.
 */

const WALL_Z = FLOOR.depth / 2;

// ---------------------------------------------------------------------------
// Materials, shared by every floor.

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? [canvas, ctx] : null;
}

/** Fine vertical grain for brushed stainless steel, as a roughness map. */
function brushedGrain(): Texture | null {
  const made = canvas2d(4, 256);
  if (!made) return null;
  const [canvas, ctx] = made;
  for (let y = 0; y < 256; y++) {
    const v = 110 + Math.floor(((Math.sin(y * 12.9898) * 43758.5453) % 1) * 60 + 30);
    ctx.fillStyle = `rgb(${String(v)},${String(v)},${String(v)})`;
    ctx.fillRect(0, y, 4, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  // Grain runs vertically: the canvas's rows become columns.
  texture.rotation = Math.PI / 2;
  return texture;
}

const steelGrain = brushedGrain();

const LIFT_MATERIALS = {
  steel: new MeshStandardMaterial({ color: '#c8ccd1', metalness: 1, roughness: 0.3, roughnessMap: steelGrain }),
  darkSteel: new MeshStandardMaterial({ color: '#151619', metalness: 0.6, roughness: 0.45 }),
  brass: new MeshStandardMaterial({ color: '#B8945A', metalness: 1, roughness: 0.32 }),
  stone: new MeshStandardMaterial({ color: '#4A3324', roughness: 0.5, metalness: 0 }),
  lobbyFloor: new MeshStandardMaterial({ color: '#4A4B4E', roughness: 0.25, metalness: 0 }),
  carWall: new MeshStandardMaterial({ color: '#6B4A33', roughness: 0.5, metalness: 0 }),
  carFloor: new MeshStandardMaterial({ color: '#2B2C2F', roughness: 0.4, metalness: 0 }),
  carLight: glow('#fff4e0'),
  displayGlass: new MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.08, metalness: 0.2 }),
  buttonIdle: new MeshStandardMaterial({ color: '#d9dce0', metalness: 0.9, roughness: 0.25 }),
  buttonLit: glow('#ffb347'),
  glass: new MeshPhysicalMaterial({ color: '#dfe9ee', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.14, depthWrite: false }),
  frosted: new MeshStandardMaterial({ color: '#f4f6f7', roughness: 0.9, metalness: 0, transparent: true, opacity: 0.55, depthWrite: false }),
  frame: new MeshStandardMaterial({ color: '#151619', metalness: 0.6, roughness: 0.45 }),
} as const;

const lanternCache = new Map<string, MeshBasicMaterial>();

/** A hall lantern's face: an amber floor number on black glass. */
function lanternMaterial(key: string): MeshBasicMaterial {
  let material = lanternCache.get(key);
  if (!material) {
    const made = canvas2d(256, 96);
    material = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    if (made) {
      const [canvas, ctx] = made;
      ctx.fillStyle = '#050506';
      ctx.fillRect(0, 0, 256, 96);
      ctx.fillStyle = '#ffae3d';
      ctx.font = 'bold 64px ui-monospace, "JetBrains Mono Variable", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, 128, 52);
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      material.map = texture;
    } else {
      material.color.set('#050506');
    }
    lanternCache.set(key, material);
  }
  return material;
}

// ---------------------------------------------------------------------------
// Lifts.

/** One lift: a lit car behind the wall, a stainless frame, and two sliding door leaves. */
function LiftCar({ x, index }: { x: number; index: number }) {
  const { floor, reducedMotion } = useFloorScene();
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const open = useRef(0);
  const W = LIFT_DOOR.width;
  const H = LIFT_DOOR.height;
  const leaf = W / 2 + 0.02; // leaves overlap a little in the middle
  const back = WALL_Z + WALL.thickness + LIFT_CAR.depth;
  const carMid = WALL_Z + WALL.thickness + LIFT_CAR.depth / 2;

  useFrame(({ camera }, dt) => {
    const target = liftDoorTarget(index, { x: camera.position.x, z: camera.position.z }, navigationStore.getState());
    open.current = reducedMotion ? target : stepDoor(open.current, target, dt);
    const eased = open.current * open.current * (3 - 2 * open.current);
    const slide = eased * (W / 2 - 0.02);
    if (left.current) left.current.position.x = -slide;
    if (right.current) right.current.position.x = slide;
  });

  return (
    <group name={`lift:${String(index + 1)}`}>
      {/* Car: wood-panelled sides, a steel back wall, stone floor, and a light panel. */}
      <Solid material={LIFT_MATERIALS.carFloor} position={[x, -0.02, carMid - 0.1]} scale={[LIFT_CAR.width, 0.04, LIFT_CAR.depth + 0.2]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.steel} position={[x, LIFT_CAR.height / 2, back + 0.02]} scale={[LIFT_CAR.width, LIFT_CAR.height, 0.04]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.carWall} position={[x - LIFT_CAR.width / 2 - 0.02, LIFT_CAR.height / 2, carMid]} scale={[0.04, LIFT_CAR.height, LIFT_CAR.depth]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.carWall} position={[x + LIFT_CAR.width / 2 + 0.02, LIFT_CAR.height / 2, carMid]} scale={[0.04, LIFT_CAR.height, LIFT_CAR.depth]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.darkSteel} position={[x, LIFT_CAR.height + 0.02, carMid]} scale={[LIFT_CAR.width + 0.08, 0.04, LIFT_CAR.depth]} castShadow={false} />
      <mesh geometry={GEOMETRIES.plane} material={LIFT_MATERIALS.carLight} rotation-x={Math.PI / 2} position={[x, LIFT_CAR.height - 0.01, carMid]} scale={[LIFT_CAR.width - 0.3, LIFT_CAR.depth - 0.4, 1]} />
      <Solid material={LIFT_MATERIALS.steel} position={[x, 0.95, back - 0.04]} scale={[LIFT_CAR.width - 0.3, 0.04, 0.04]} castShadow={false} />
      {/* Threshold. */}
      <Solid material={LIFT_MATERIALS.steel} position={[x, 0.005, WALL_Z + WALL.thickness / 2]} scale={[W, 0.01, WALL.thickness]} castShadow={false} />
      {/* Door leaves slide sideways into the wall. */}
      <group position={[x, 0, WALL_Z + 0.06]}>
        <group ref={left}>
          <Solid material={LIFT_MATERIALS.steel} position={[-leaf / 2 + 0.01, H / 2, 0]} scale={[leaf, H, 0.03]} />
        </group>
        <group ref={right}>
          <Solid material={LIFT_MATERIALS.steel} position={[leaf / 2 - 0.01, H / 2, 0.035]} scale={[leaf, H, 0.03]} />
        </group>
      </group>
      {/* Stainless architrave around the opening. */}
      <Solid material={LIFT_MATERIALS.brass} position={[x - W / 2 - 0.04, H / 2, WALL_Z - 0.04]} scale={[0.08, H, 0.08]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.brass} position={[x + W / 2 + 0.04, H / 2, WALL_Z - 0.04]} scale={[0.08, H, 0.08]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.brass} position={[x, H + 0.04, WALL_Z - 0.04]} scale={[W + 0.16, 0.08, 0.08]} castShadow={false} />
      {/* Hall lantern: the floor number above the door. */}
      <Solid material={LIFT_MATERIALS.displayGlass} position={[x, H + 0.3, WALL_Z - 0.05]} scale={[0.46, 0.18, 0.02]} castShadow={false} />
      <mesh geometry={GEOMETRIES.plane} material={lanternMaterial(floorBadge(floor))} position={[x, H + 0.3, WALL_Z - 0.061]} rotation-y={Math.PI} scale={[0.42, 0.15, 1]} />
    </group>
  );
}

/** The lift lobby: a stone portal with two lifts, a call panel between them, and a stone floor inlay. */
export function LiftBank() {
  const handlers = useMemo(() => interactProps({ id: 'elevator', label: 'Elevator' }), []);
  const half = LIFT_BANK.width / 2;
  const cx = LIFT_BANK.center;
  const depth = 0.06;
  const z = WALL_Z - depth / 2;
  const H = LIFT_DOOR.height;
  const W = LIFT_DOOR.width;
  const [a = 0, b = 0] = LIFT_DOORS_X;
  // Stone pieces around the two openings: outer jambs, the pier between, and a header.
  const jamb = (from: number, to: number) => ({ position: [(from + to) / 2, H / 2, z] as [number, number, number], scale: [to - from, H, depth] as [number, number, number] });
  const stone = [
    jamb(cx - half, a - W / 2 - 0.08),
    jamb(a + W / 2 + 0.08, b - W / 2 - 0.08),
    jamb(b + W / 2 + 0.08, cx + half),
    { position: [cx, (H + WALL.height) / 2, z] as [number, number, number], scale: [LIFT_BANK.width, WALL.height - H, depth] as [number, number, number] },
  ];
  return (
    <group name="lift-bank" userData={{ interactiveId: 'elevator' }} {...handlers}>
      {stone.map((s, i) => (
        <Solid key={i} material={LIFT_MATERIALS.stone} {...s} castShadow={false} />
      ))}
      {/* Polished stone lobby floor in front of the lifts. */}
      <mesh geometry={GEOMETRIES.plane} material={LIFT_MATERIALS.lobbyFloor} rotation-x={-Math.PI / 2} position={[cx, 0.013, WALL_Z - 1.0]} scale={[LIFT_BANK.width + 0.6, 2.0, 1]} receiveShadow />
      {LIFT_DOORS_X.map((x, i) => (
        <LiftCar key={x} x={x} index={i} />
      ))}
      {/* Call panel on the pier between the lifts. */}
      <group position={[cx, 1.1, WALL_Z - depth - 0.01]}>
        <Solid material={LIFT_MATERIALS.steel} scale={[0.12, 0.3, 0.02]} castShadow={false} />
        <mesh geometry={GEOMETRIES.cylinder} material={LIFT_MATERIALS.buttonLit} position={[0, 0.06, -0.012]} rotation-x={Math.PI / 2} scale={[0.05, 0.01, 0.05]} />
        <mesh geometry={GEOMETRIES.cylinder} material={LIFT_MATERIALS.buttonIdle} position={[0, -0.06, -0.012]} rotation-x={Math.PI / 2} scale={[0.05, 0.01, 0.05]} />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Glass partitions.

function Partition({ partition }: { partition: GlassPartition }) {
  const { from, to } = partition;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const angle = Math.atan2(-(to.z - from.z), to.x - from.x);
  const H = PARTITION.height;
  const t = PARTITION.thickness;
  const posts = Math.max(1, Math.round(length / 1.2));
  return (
    <group name={`glass:${partition.id}`} position={[(from.x + to.x) / 2, 0, (from.z + to.z) / 2]} rotation-y={angle}>
      <mesh geometry={GEOMETRIES.box} material={LIFT_MATERIALS.glass} position-y={H / 2} scale={[length, H, 0.012]} />
      {/* Frosted privacy band at eye level. */}
      <mesh geometry={GEOMETRIES.box} material={LIFT_MATERIALS.frosted} position-y={1.25} scale={[length, 0.28, 0.014]} />
      <Solid material={LIFT_MATERIALS.frame} position={[0, 0.03, 0]} scale={[length, 0.06, t]} castShadow={false} />
      <Solid material={LIFT_MATERIALS.frame} position={[0, H + 0.03, 0]} scale={[length, 0.06, t]} castShadow={false} />
      {Array.from({ length: posts + 1 }, (_, i) => (
        <Solid key={i} material={LIFT_MATERIALS.frame} position={[-length / 2 + (length * i) / posts, H / 2, 0]} scale={[0.035, H, t]} castShadow={false} />
      ))}
      {/* Head channel up to the ceiling. */}
      <Solid material={LIFT_MATERIALS.frame} position={[0, (H + WALL.height) / 2 + 0.03, 0]} scale={[length, WALL.height - H - 0.06, 0.02]} castShadow={false} />
    </group>
  );
}

export function GlassPartitions() {
  return (
    <group name="glass-partitions">
      {GLASS_PARTITIONS.map((p) => (
        <Partition key={p.id} partition={p} />
      ))}
    </group>
  );
}
