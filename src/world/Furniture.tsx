import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh } from 'three';
import { COLORS } from '../ui/tokens.ts';
import { interactProps } from './interactable.ts';
import { floorLabel } from './labels.ts';
import { onGlowLayer } from './glow.ts';
import { InstancedProps } from './InstancedProps.tsx';
import { KanbanWall } from './board/KanbanWall.tsx';
import {
  DESK,
  FLOOR,
  LANDMARKS,
  MEETING_TABLE,
  QA_STATION,
  QA_STATIONS,
  type LandmarkId,
  type Point2,
} from './layout.ts';
import {
  GEOMETRIES,
  MATERIALS,
  WORKSTATION,
  glow,
  surface,
} from './materials.ts';
import {
  paintQa,
  paintStatus,
  paintTablet,
  type QaDisplay,
  type StatusTile,
} from './screens/displays.ts';
import type { OfficeBoard } from './board/officeBoard.ts';
import type { DeskView } from './deskViews.ts';
import { paintScreen } from './screens/drawTerminal.ts';
import { VACANT_SCREEN, type ScreenModel } from './screens/screenModel.ts';
import { useFloorScene } from './floorScene.ts';
import {
  DESK_MONITOR,
  MONITOR_SCREEN,
  MONITOR_SCREEN_Y,
  QA_MONITOR,
  RECEPTION_MONITOR,
} from './props.ts';
import { useThrottledScreen } from './screens/useThrottledScreen.ts';
import type { Part } from './instancing.ts';
import { Merged } from './Merged.tsx';
import { Cove } from './CoveStrip.tsx';
import { Solid, type Vec3 } from './Solid.tsx';
import { usePaintedTexture } from './useTexture.ts';

/**
 * Furnishings. Every solid reuses the shared unit geometries and
 * the floor's materials, scaled per mesh. Chairs, plants, and monitor bodies
 * are instanced (`InstancedProps`). Screens and the whiteboard paint the
 * snapshot onto canvas textures; they only read it.
 */

function landmark(id: LandmarkId) {
  const found = LANDMARKS.find((l) => l.id === id);
  if (!found) throw new Error(`Unknown landmark ${id}`);
  return found;
}

/** Click handlers, but only where the floor is interactive. */
function useInteract(target: { id: string; label: string }, always = false) {
  const { interactive } = useFloorScene();
  return interactive || always ? interactProps(target) : {};
}

/** A flat sticker label. Faces south (+z) unless rotated. */
function Plate({ text, height, position, rotationY = 0, colors }: { text: string; height: number; position: Vec3; rotationY?: number; colors?: Parameters<typeof floorLabel>[1] }) {
  const label = floorLabel(text, colors);
  return <mesh geometry={GEOMETRIES.plane} material={label.material} position={position} rotation-y={rotationY} scale={[height * label.aspect, height, 1]} />;
}

const SCREEN = MONITOR_SCREEN;

/** Blinking prompt cursor; steady when motion is reduced. */
function Cursor({ position, color }: { position: Vec3; color: string }) {
  const ref = useRef<Mesh>(null);
  const { reducedMotion } = useFloorScene();
  useFrame(({ clock }) => {
    if (ref.current) ref.current.visible = reducedMotion || Math.floor(clock.elapsedTime * 2) % 2 === 0;
  });
  return <mesh ref={ref} geometry={GEOMETRIES.plane} material={glow(color)} position={position} scale={[0.022, 0.034, 1]} />;
}

/**
 * A monitor's screen, facing south (+z), showing a painted terminal or
 * screensaver. Its stand and bezel are instanced with the other monitors.
 * Far screens repaint late or not at all (`useThrottledScreen`).
 */
function MonitorScreen({ position, model: latest, rotationY = 0 }: { position: Vec3; model: ScreenModel; rotationY?: number }) {
  const anchor = useRef<Group>(null);
  const model = useThrottledScreen(latest, anchor);
  const painted = paintScreen(model);
  const cursor = painted?.cursor;
  const sy = MONITOR_SCREEN_Y;
  return (
    <group ref={anchor} position={position} rotation-y={rotationY}>
      <mesh ref={onGlowLayer} geometry={GEOMETRIES.plane} position={[0, sy, 0.007]} scale={[SCREEN.width, SCREEN.height, 1]}>
        {painted ? <meshBasicMaterial map={painted.texture} toneMapped={false} /> : <meshBasicMaterial color={COLORS.screen} />}
      </mesh>
      {cursor && (
        <Cursor
          position={[-SCREEN.width / 2 + cursor.x * SCREEN.width + 0.012, sy + SCREEN.height / 2 - cursor.y * SCREEN.height, 0.009]}
          color={model.runtime.accent}
        />
      )}
    </group>
  );
}

/** Small things that make a desk look used, baked into a mesh or two per desk. Deterministic per desk. */
function DeskClutter({ index, top }: { index: number; top: number }) {
  const { materials } = useFloorScene();
  const mug = surface(['#f4f2ee', '#2f3b4a', '#b5543a', '#d9d4c7'][index % 4] ?? '#f4f2ee', 'gloss');
  const parts: Part[] = [
    ...tabletParts(top),
    { geometry: 'cylinder', material: mug, position: [0.6, top + 0.05, 0.12], scale: [0.08, 0.1, 0.08] },
    { geometry: 'ring', material: mug, position: [0.65, top + 0.05, 0.12], scale: [0.06, 0.06, 0.06], rotation: [0, Math.PI / 2, 0], castShadow: false },
  ];
  if (index % 2 === 0) {
    parts.push(
      { geometry: 'cylinder', material: materials.pot, position: [-0.62, top + 0.06, -0.2], scale: [0.11, 0.12, 0.11] },
      { geometry: 'foliage', material: materials.leaf, position: [-0.62, top + 0.11, -0.2], scale: [0.26, 0.2, 0.26], rotation: [0, index, 0] },
    );
  } else {
    parts.push(
      { material: BOOKS[0], position: [-0.6, top + 0.015, -0.15], scale: [0.24, 0.03, 0.17], rotation: [0, 0.12 * index, 0] },
      { material: BOOKS[1], position: [-0.59, top + 0.045, -0.15], scale: [0.22, 0.03, 0.16], rotation: [0, 0.12 * index + 0.05, 0] },
      { material: BOOKS[2], position: [-0.61, top + 0.072, -0.15], scale: [0.21, 0.024, 0.15], rotation: [0, 0.12 * index - 0.04, 0] },
    );
  }
  // Over-ear headphones put down flat at some desks, a refillable bottle at others.
  if (index % 3 === 0) {
    const [hx, hz] = [-0.6, 0.15];
    parts.push(
      {
        geometry: 'ring',
        material: HEADPHONES.band,
        position: [hx, top + 0.012, hz],
        scale: [0.2, 0.2, 0.2],
        rotation: [-Math.PI / 2, 0, 0],
        castShadow: false,
      },
      {
        geometry: 'cylinder',
        material: HEADPHONES.cup,
        position: [hx - 0.08, top + 0.02, hz],
        scale: [0.075, 0.04, 0.085],
      },
      {
        geometry: 'cylinder',
        material: HEADPHONES.cup,
        position: [hx + 0.08, top + 0.02, hz],
        scale: [0.075, 0.04, 0.085],
      },
    );
  } else if (index % 3 === 1) {
    const bottle = BOTTLES[index % BOTTLES.length] ?? BOTTLES[0];
    parts.push(
      {
        geometry: 'cylinder',
        material: bottle,
        position: [-0.5, top + 0.1, 0.0],
        scale: [0.07, 0.2, 0.07],
      },
      {
        geometry: 'cylinder',
        material: WORKSTATION.aluminium,
        position: [-0.5, top + 0.215, 0.0],
        scale: [0.05, 0.03, 0.05],
        castShadow: false,
      },
    );
  }
  return <Merged parts={parts} />;
}

const HEADPHONES = {
  band: surface('#2a2b2e', 'satin'),
  cup: surface('#3a3b3f', 'matte'),
} as const;
const BOTTLES = [
  surface('#5f7a68', 'satin'),
  surface('#e8e4dc', 'satin'),
  surface('#2f4a6b', 'satin'),
] as const;

/**
 * The desk tablet: leans back on an aluminium stand to the right of the monitor,
 * facing the chair. Its screen is a separate mesh; it paints the office state.
 */
const TABLET = { x: 0.53, z: -0.05, width: 0.28, height: 0.2, depth: 0.008, lean: 0.35 } as const;
const TABLET_SCREEN = { width: 0.262, height: 0.188 } as const;

/** Where the tablet's centre sits and which way its face points, in desk space. */
function tabletPose(top: number) {
  const { lean, height } = TABLET;
  const bottom = top + 0.014;
  const center: Vec3 = [TABLET.x, bottom + (height / 2) * Math.cos(lean), TABLET.z - (height / 2) * Math.sin(lean)];
  const normal: Vec3 = [0, Math.sin(lean), Math.cos(lean)];
  return { center, normal };
}

function tabletParts(top: number): Part[] {
  const { center } = tabletPose(top);
  const { lean } = TABLET;
  return [
    { material: MATERIALS.bezel, position: center, scale: [TABLET.width, TABLET.height, TABLET.depth], rotation: [-lean, 0, 0] },
    // Front lip and back strut of the stand.
    { material: WORKSTATION.aluminium, position: [TABLET.x, top + 0.007, TABLET.z + 0.012], scale: [0.16, 0.014, 0.03], castShadow: false },
    { material: WORKSTATION.aluminium, position: [TABLET.x, top + 0.055, center[2] - 0.05], scale: [0.1, 0.11, 0.006], rotation: [0.55, 0, 0] },
  ];
}

function DeskTablet({ view, top }: { view: DeskView; top: number }) {
  const { center, normal } = tabletPose(top);
  // Repaints follow the monitors' pace: at once up close, later or not at all far away.
  const anchor = useRef<Mesh>(null);
  const face = useThrottledScreen(view.tablet, anchor);
  const texture = usePaintedTexture(view.desk ? face.key : 'tablet:off', () =>
    view.desk ? paintTablet(face) : null,
  );
  const position: Vec3 = [
    center[0] + normal[0] * 0.0045,
    center[1] + normal[1] * 0.0045,
    center[2] + normal[2] * 0.0045,
  ];
  return (
    <mesh
      ref={(m) => {
        anchor.current = m;
        if (texture) onGlowLayer(m);
      }}
      geometry={GEOMETRIES.plane}
      position={position}
      rotation-x={-TABLET.lean}
      scale={[TABLET_SCREEN.width, TABLET_SCREEN.height, 1]}
    >
      {texture ? (
        <meshBasicMaterial map={texture} toneMapped={false} />
      ) : (
        <meshBasicMaterial color="#0b0c0f" />
      )}
    </mesh>
  );
}

const BOOKS = [surface('#7a2e2a', 'satin'), surface('#2e4a62', 'satin'), surface('#d8cfbd', 'matte')] as const;

function Desk({ view, index }: { view: DeskView; index: number }) {
  const { materials } = useFloorScene();
  const { x, z } = view.slot;
  const top = DESK.height;
  const handlers = useInteract(view.desk ? { id: view.desk.id, label: `${view.name}'s desk` } : { id: 'none', label: '' });
  return (
    <group
      name={view.desk?.id ?? `desk:vacant:${String(index)}`}
      userData={view.desk ? { interactiveId: view.desk.id, agentId: view.desk.agentId } : {}}
      position={[x, 0, z]}
      {...(view.desk ? handlers : {})}
    >
      {/* The oak top; its metal frame, pedestal, and keyboard are instanced (`props.ts`). */}
      <Solid geometry="rounded" material={materials.deskTop} position={[0, top - 0.015, 0]} scale={[DESK.width, 0.03, DESK.depth]} />
      <MonitorScreen position={[DESK_MONITOR.x, top, DESK_MONITOR.z]} model={view.screen} />
      <DeskClutter index={index} top={top} />
      <DeskTablet view={view} top={top} />
      {/* Light from the screen pooling on the desk. */}
      <mesh geometry={GEOMETRIES.plane} material={materials.screenPool} rotation-x={-Math.PI / 2} position={[0, top + 0.002, 0.05]} scale={[1.5, 0.9, 1]} />
    </group>
  );
}

function QaLab({ qa, qaKey }: { qa: QaDisplay; qaKey: string }) {
  const { footprint } = landmark('qa-screen');
  const { materials } = useFloorScene();
  const handlers = useInteract(landmark('qa-screen'));
  const texture = usePaintedTexture(qaKey, () => paintQa(qa));
  return (
    <group name="qa-lab">
      <group name="qa-screen" userData={{ interactiveId: 'qa-screen' }} {...handlers} position={[footprint.center.x, 1.75, footprint.center.z]}>
        <Solid material={MATERIALS.bezel} position={[0, 0, -0.01]} scale={[footprint.width + 0.12, 1.37, 0.06]} />
        <mesh ref={onGlowLayer} geometry={GEOMETRIES.plane} position={[0, 0, 0.025]} scale={[footprint.width, 1.25, 1]}>
          {texture ? <meshBasicMaterial map={texture} toneMapped={false} /> : <meshBasicMaterial color={COLORS.screen} />}
        </mesh>
        <Solid material={materials.accent} position={[0, -0.72, 0.02]} scale={[footprint.width + 0.12, 0.06, 0.08]} />
      </group>
      {QA_STATIONS.map((p, i) => (
        <QaStation key={`${String(p.x)}:${String(p.z)}`} at={p} index={i} />
      ))}
    </group>
  );
}

const QA_SCREEN_MODEL: ScreenModel = { ...VACANT_SCREEN, key: 'qa-station', caption: ['QA bench', 'Simulated device tests'] };

function QaStation({ at, index }: { at: Point2; index: number }) {
  const { materials } = useFloorScene();
  const top = QA_STATION.height;
  return (
    <group position={[at.x, 0, at.z]}>
      <Solid geometry="rounded" material={materials.deskTop} position={[0, top - 0.015, 0]} scale={[QA_STATION.width, 0.03, QA_STATION.depth]} />
      <MonitorScreen position={[QA_MONITOR.x, top, QA_MONITOR.z]} model={QA_SCREEN_MODEL} />
      {/* A phone and a tablet on stands, for device testing. */}
      <Solid material={MATERIALS.bezel} position={[0.45, top + 0.12, -0.1]} scale={[0.12, 0.22, 0.02]} rotation={[-0.2, 0, 0]} />
      <Solid material={MATERIALS.bezel} position={[0.15, top + 0.13, -0.1]} scale={[0.3, 0.22, 0.02]} rotation={[-0.2, 0, 0]} />
      <mesh ref={onGlowLayer} geometry={GEOMETRIES.plane} material={glow(index % 2 ? '#4cc9f0' : '#80ed99')} position={[0.45, top + 0.12, -0.087]} rotation-x={-0.2} scale={[0.1, 0.19, 1]} />
      <mesh ref={onGlowLayer} geometry={GEOMETRIES.plane} material={glow('#ffd166')} position={[0.15, top + 0.13, -0.087]} rotation-x={-0.2} scale={[0.27, 0.19, 1]} />
    </group>
  );
}

function StatusDisplay({ title, tiles, statusKey, source }: { title: string; tiles: readonly StatusTile[]; statusKey: string; source?: string }) {
  const { footprint } = landmark('status-display');
  const { materials } = useFloorScene();
  const handlers = useInteract(landmark('status-display'));
  const texture = usePaintedTexture(statusKey, () => paintStatus(title, tiles, source));
  return (
    <group name="status-display" userData={{ interactiveId: 'status-display' }} {...handlers} position={[footprint.center.x, 0, footprint.center.z]}>
      <Solid material={materials.trim} position={[0, 0.04, 0]} scale={[footprint.width * 0.5, 0.08, footprint.depth]} />
      <Solid material={materials.trim} position={[0, 0.65, 0]} scale={[0.1, 1.2, 0.1]} />
      <Solid material={MATERIALS.bezel} position={[0, 1.5, 0]} scale={[footprint.width, 0.98, 0.1]} />
      {/* Faces north, towards the approach spot. */}
      <mesh ref={onGlowLayer} geometry={GEOMETRIES.plane} position={[0, 1.5, -0.052]} rotation-y={Math.PI} scale={[footprint.width - 0.08, 0.9, 1]}>
        {texture ? <meshBasicMaterial map={texture} toneMapped={false} /> : <meshBasicMaterial color={COLORS.screen} />}
      </mesh>
      <Solid material={materials.accent} position={[0, 1.02, 0]} scale={[footprint.width, 0.05, 0.12]} />
    </group>
  );
}

const RECEPTION = {
  body: surface('#2b2c2f', 'satin'),
  stone: surface('#e6e1d8', 'gloss'),
} as const;

function Reception({ plaque }: { plaque: string }) {
  const { footprint } = landmark('reception');
  const { materials } = useFloorScene();
  const handlers = useInteract(landmark('reception'));
  const { x, z } = footprint.center;
  // A black plaque with sand lettering, quiet like the rest of the shell.
  const accent = { background: '#151619', text: '#d6c3a5' };
  return (
    <group
      name="reception"
      userData={{ interactiveId: 'reception' }}
      {...handlers}
      position={[x, 0, z]}
    >
      {/* A charcoal counter under a pale stone top, lit by a warm strip in the shadow gap (photo 4). */}
      <Solid
        geometry="rounded"
        material={RECEPTION.body}
        position={[0, 0.53, 0]}
        scale={[footprint.width, 1.02, footprint.depth]}
      />
      <Solid
        material={materials.wood}
        position={[0, 0.05, 0]}
        scale={[footprint.width - 0.08, 0.1, footprint.depth - 0.08]}
      />
      <Solid
        geometry="rounded"
        material={RECEPTION.stone}
        position={[0, 1.1, 0]}
        scale={[footprint.width + 0.14, 0.06, footprint.depth + 0.14]}
      />
      <Cove
        position={[-footprint.width / 2 - 0.004, 1.02, 0]}
        length={footprint.depth - 0.1}
        rotationY={-Math.PI / 2}
        wash={0.9}
        strength={0.4}
      />
      <MonitorScreen
        position={[RECEPTION_MONITOR.x, RECEPTION_MONITOR.y, RECEPTION_MONITOR.z]}
        model={{ ...VACANT_SCREEN, key: `reception|${plaque}`, caption: ['Welcome', plaque] }}
        rotationY={RECEPTION_MONITOR.rotationY}
      />
      <Solid geometry="sphere" material={surface('#ffd166')} position={[0.1, 1.2, 0.9]} scale={[0.12, 0.08, 0.12]} />
      {/* Project plaque on the east wall behind the counter. */}
      <Plate text={plaque} height={0.5} position={[2.75, 1.95, 0]} rotationY={-Math.PI / 2} colors={accent} />
      <Plate text={plaque} height={0.24} position={[-footprint.width / 2 - 0.01, 0.75, 0]} rotationY={-Math.PI / 2} />
    </group>
  );
}

function MeetingArea() {
  const { materials } = useFloorScene();
  // Its chairs are instanced with the others (`props.ts`).
  const { center, radius, height } = MEETING_TABLE;
  return (
    <group name="meeting-table" position={[center.x, 0, center.z]}>
      <Solid geometry="cylinder" material={materials.deskTop} position={[0, height - 0.015, 0]} scale={[radius * 2, 0.03, radius * 2]} />
      <Solid geometry="cylinder" material={MATERIALS.metal} position={[0, (height - 0.03) / 2, 0]} scale={[0.1, height - 0.03, 0.1]} />
      <Solid geometry="cylinder" material={MATERIALS.metal} position={[0, 0.012, 0]} scale={[0.75, 0.024, 0.75]} />
      {/* A glass vase with a sprig of green. */}
      <Solid geometry="cylinder" material={materials.window} position={[0, height + 0.1, 0]} scale={[0.1, 0.2, 0.1]} castShadow={false} />
      <Solid geometry="foliage" material={materials.leaf} position={[0, height + 0.12, 0]} scale={[0.3, 0.28, 0.3]} />
    </group>
  );
}

/** Greenhouse floors: planters hung from the ceiling. Above head height, so nothing to walk around. */
const HANGING_PLANTERS: readonly Point2[] = [
  { x: -7.4, z: -5.4 },
  { x: -4.3, z: -5.4 },
  { x: -1.4, z: -5.4 },
  { x: 1.5, z: -5.4 },
  { x: 4.4, z: -5.4 },
  { x: -10, z: 2.6 },
  { x: 4.5, z: 2.6 },
  { x: -5.2, z: 3.4 },
];

function HangingPlanter({ at }: { at: Point2 }) {
  const { materials } = useFloorScene();
  return (
    <group position={[at.x, 0, at.z]}>
      <mesh geometry={GEOMETRIES.cylinder} material={MATERIALS.metal} position={[0, 2.78, 0]} scale={[0.015, 0.44, 0.015]} />
      <Solid geometry="sphere" material={materials.pot} position={[0, 2.5, 0]} scale={[0.36, 0.26, 0.36]} />
      {/* Trailing leaves spill over the rim and hang down. */}
      <Solid geometry="foliage" material={materials.leaf} position={[0, 2.62, 0]} scale={[0.7, 0.25, 0.7]} />
      <Solid geometry="foliage" material={materials.leafDark} position={[0, 2.55, 0]} scale={[0.6, 0.55, 0.6]} rotation={[Math.PI, 0.7, 0]} />
    </group>
  );
}

/**
 * Large framed abstract prints on the south wall (style guide v4, photo 4):
 * soft shapes in greige, charcoal, cream and one accent on a pale mount in a
 * slim black frame. Flat discs and bars, merged into one mesh per colour.
 */
const GRAPHIC = {
  greige: surface('#a79c8f', 'matte'),
  charcoal: surface('#2b2c2f', 'matte'),
  sand: surface('#d6c3a5', 'matte'),
  rust: surface('#c8692f', 'matte'),
  navy: surface('#1f2c48', 'matte'),
  teal: surface('#3f8c8a', 'matte'),
} as const;
const MOUNT = surface('#efebe4', 'matte');
const FRAME_BLACK = surface('#151619', 'satin');

type Graphic = readonly {
  shape: 'disc' | 'bar';
  color: keyof typeof GRAPHIC;
  x: number;
  y: number;
  w: number;
  h?: number;
}[];

/** Each print: its centre along the wall, its size, and its shapes relative to the centre. */
const GRAPHICS: readonly { x: number; w: number; h: number; parts: Graphic }[] =
  [
    {
      x: -4.4,
      w: 1.2,
      h: 1.5,
      parts: [
        { shape: 'bar', color: 'greige', x: -0.18, y: 0.1, w: 0.5, h: 1.0 },
        { shape: 'disc', color: 'charcoal', x: 0.15, y: 0.25, w: 0.5 },
        { shape: 'bar', color: 'rust', x: 0.2, y: -0.42, w: 0.6, h: 0.08 },
      ],
    },
    {
      x: 2.3,
      w: 1.6,
      h: 1.1,
      parts: [
        { shape: 'disc', color: 'sand', x: -0.35, y: 0.05, w: 0.7 },
        { shape: 'disc', color: 'navy', x: 0.25, y: -0.05, w: 0.55 },
        { shape: 'bar', color: 'charcoal', x: 0.1, y: 0.35, w: 1.1, h: 0.03 },
      ],
    },
    {
      x: 10.4,
      w: 1.0,
      h: 1.3,
      parts: [
        { shape: 'bar', color: 'charcoal', x: 0, y: -0.15, w: 0.7, h: 0.7 },
        { shape: 'disc', color: 'teal', x: 0.12, y: 0.25, w: 0.38 },
        { shape: 'bar', color: 'sand', x: -0.15, y: 0.2, w: 0.08, h: 0.7 },
      ],
    },
  ];

function WallGraphics() {
  const z = FLOOR.depth / 2 - 0.13;
  const y = 1.7;
  const parts: Part[] = GRAPHICS.flatMap(({ x, w, h, parts: shapes }) => [
    // The prints face -z (into the room), so 'right' along a print is -x.
    {
      material: FRAME_BLACK,
      position: [x, y, z - 0.015],
      scale: [w + 0.06, h + 0.06, 0.03],
    },
    {
      material: MOUNT,
      position: [x, y, z - 0.031],
      scale: [w, h, 0.002],
      castShadow: false,
    },
    ...shapes.map((g, i): Part => {
      const out = z - 0.034 - i * 0.002;
      return g.shape === 'disc'
        ? {
            geometry: 'cylinder',
            material: GRAPHIC[g.color],
            position: [x - g.x, y + g.y, out],
            scale: [g.w, 0.002, g.w],
            rotation: [Math.PI / 2, 0, 0],
            castShadow: false,
          }
        : {
            material: GRAPHIC[g.color],
            position: [x - g.x, y + g.y, out],
            scale: [g.w, g.h ?? 0.1, 0.002],
            castShadow: false,
          };
    }),
  ]);
  return (
    <group name="wall-graphics">
      <Merged parts={parts} />
    </group>
  );
}

export interface FurnitureProps {
  desks: readonly DeskView[];
  /** Text for the reception plaque: the project, or the vacant floor's name. */
  plaque: string;
  /** `selected` is the task outlined on the wall; `key` changes whenever the painted board would. */
  board: { board: OfficeBoard; selected: string | null; key: string };
  qa: { display: QaDisplay; key: string };
  status: { title: string; tiles: readonly StatusTile[]; key: string; source?: string };
}

export function Furniture({ desks, plaque, board, qa, status }: FurnitureProps) {
  const { floor } = useFloorScene();
  return (
    <group name="furniture">
      {desks.map((view, i) => (
        <Desk key={view.desk?.id ?? `vacant:${String(i)}`} view={view} index={i} />
      ))}
      <KanbanWall board={board.board} selected={board.selected} boardKey={board.key} />
      <QaLab qa={qa.display} qaKey={qa.key} />
      <StatusDisplay title={status.title} tiles={status.tiles} statusKey={status.key} {...(status.source ? { source: status.source } : {})} />
      <Reception plaque={plaque} />
      <MeetingArea />
      <WallGraphics />
      <InstancedProps desks={desks} />
      {floor.theme.lush && HANGING_PLANTERS.map((p) => <HangingPlanter key={`${String(p.x)}:${String(p.z)}`} at={p} />)}
    </group>
  );
}
