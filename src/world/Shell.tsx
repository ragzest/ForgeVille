import { useMemo } from 'react';
import { glowLayerWhen } from './glow.ts';

import { GlassPartitions, LiftBank } from './Architecture.tsx';
import {
  CEILING_LAMPS,
  DESK,
  DESK_SLOTS,
  FLOOR,
  LIFT_BANK,
  WALL,
  WINDOW_HEIGHT,
  WINDOW_SILL,
  WINDOWS,
  ZONES,
  wallLength,
  wallPieces,
  type WallSide,
  type Zone,
} from './layout.ts';
import { GEOMETRIES, carpetMaterial, streakedCarpet } from './materials.ts';
import { RUG_BORDER, ZONE_RUG, deepen, roundedRug } from './rugs.ts';
import { useFloorScene } from './floorScene.ts';
import { Solid, type Vec3 } from './Solid.tsx';
import {
  BULKHEAD,
  LAMP_PANEL,
  PANEL_Y,
  ceilingParts,
  pendantParts,
  recessedLamps,
} from './ceiling.ts';

/** Recessed panels, less those a desk pendant replaces. */
/** The oak egg-crate has no recessed panels: light comes from the pendants and the bulkhead strips. */
const PANEL_LAMPS: ReturnType<typeof recessedLamps> = [];
import { Merged } from './Merged.tsx';
import type { Part } from './instancing.ts';
import { Cove } from './CoveStrip.tsx';
import { MeetingShell } from './MeetingShell.tsx';
import {
  FINISH_DEPTH,
  SKIRTING,
  WALL_FINISH,
  finishParts,
  type WallBox,
} from './wallFinish.ts';

/**
 * The room itself: a wood or concrete floor, walls with real window openings, an accent
 * stripe and skirting, a ceiling with lamps, and a rug per zone. The ceiling
 * and lamps face down only, so the overview camera looks straight through them.
 */

const HALF_W = FLOOR.width / 2;
const HALF_D = FLOOR.depth / 2;
const T = WALL.thickness;
const WINDOW_TOP = WINDOW_SILL + WINDOW_HEIGHT;

/** A wall's length and how to turn its local (along, height, depth) into world space. */
const SIDES: Readonly<Record<WallSide, { length: number; place: (along: number, y: number, inward: number) => Vec3; alongX: boolean }>> = {
  north: { length: wallLength('north'), alongX: true, place: (u, y, d) => [u, y, -HALF_D - T / 2 + d] },
  south: { length: wallLength('south'), alongX: true, place: (u, y, d) => [u, y, HALF_D + T / 2 - d] },
  west: { length: wallLength('west'), alongX: false, place: (u, y, d) => [-HALF_W - T / 2 + d, y, u] },
  east: { length: wallLength('east'), alongX: false, place: (u, y, d) => [HALF_W + T / 2 - d, y, u] },
};

function boxFor(side: WallSide, from: number, to: number, bottom: number, top: number, depth: number, inward: number) {
  const { place, alongX } = SIDES[side];
  const len = to - from;
  const position = place((from + to) / 2, (bottom + top) / 2, inward);
  const scale: Vec3 = alongX ? [len, top - bottom, depth] : [depth, top - bottom, len];
  return { position, scale };
}

/** Stretches of a wall, between `start` and `end`, that are solid from floor to ceiling. */
function trimSpans(side: WallSide, start: number, end: number): [number, number][] {
  const bank: [number, number] | null = side === 'south' ? [LIFT_BANK.center - LIFT_BANK.width / 2, LIFT_BANK.center + LIFT_BANK.width / 2] : null;
  const spans: [number, number][] = [];
  for (const p of wallPieces(side)) {
    if (p.bottom !== 0 || p.top !== WALL.height) continue;
    const from = Math.max(p.from, start);
    const to = Math.min(p.to, end);
    if (bank && from < bank[1] && to > bank[0]) {
      if (bank[0] - from > 0.05) spans.push([from, bank[0]]);
      if (to - bank[1] > 0.05) spans.push([bank[1], to]);
    } else if (to - from > 0.05) spans.push([from, to]);
  }
  return spans;
}

function Wall({ side }: { side: WallSide }) {
  const { materials } = useFloorScene();
  const { length } = SIDES[side];
  // Skirting sits just proud of the finishes.
  const inner = T / 2 + FINISH_DEPTH / 2 + 0.006;
  // Finishes and skirting run along the solid piers only: they stop at glazing and the lift bank.
  const spans = useMemo(() => trimSpans(side, -length / 2 + T, length / 2 - T), [side, length]);
  const finish = useMemo(() => {
    const box: WallBox = (along, y, out, [a, h, o]) => boxFor(side, along - a / 2, along + a / 2, y - h / 2, y + h / 2, o, T / 2 + out);
    return finishParts(side, spans, materials.finish, box);
  }, [side, materials, spans]);
  const paint = WALL_FINISH[side] === 'accent' ? materials.accentWall : materials.wall;
  return (
    <group name={`wall:${side}`}>
      {wallPieces(side).map((p) => {
        const { position, scale } = boxFor(side, p.from, p.to, p.bottom, p.top, T, 0);
        return <Solid key={`${String(p.from)}:${String(p.bottom)}`} material={paint} position={position} scale={scale} />;
      })}
      {spans.map(([from, to]) => (
        <Solid key={from} material={materials.skirting} {...boxFor(side, from, to, 0, SKIRTING, FINISH_DEPTH + 0.012, inner)} castShadow={false} />
      ))}
      <Merged parts={finish} />
    </group>
  );
}

function WindowFrame({ side, offset, width }: { side: WallSide; offset: number; width: number }) {
  const { materials } = useFloorScene();
  // Slim aluminium curtain-wall framing: head, sill, jambs, and a mullion every ~1.3 m.
  const f = 0.03;
  const panes = Math.max(1, Math.round(width / 1.3));
  const mullions = Array.from({ length: panes - 1 }, (_, i) => offset - width / 2 + (width * (i + 1)) / panes);
  const pieces = [
    boxFor(side, offset - width / 2, offset + width / 2, WINDOW_SILL - f, WINDOW_SILL, T + 0.04, 0.01), // sill
    boxFor(side, offset - width / 2, offset + width / 2, WINDOW_TOP, WINDOW_TOP + f, T + 0.02, 0),
    boxFor(side, offset - width / 2, offset - width / 2 + f, WINDOW_SILL, WINDOW_TOP, T + 0.02, 0),
    boxFor(side, offset + width / 2 - f, offset + width / 2, WINDOW_SILL, WINDOW_TOP, T + 0.02, 0),
    ...mullions.map((m) => boxFor(side, m - f / 2, m + f / 2, WINDOW_SILL, WINDOW_TOP, 0.1, 0)),
  ];
  const glass = boxFor(side, offset - width / 2, offset + width / 2, WINDOW_SILL, WINDOW_TOP, 0.02, 0);
  return (
    <group name={`window:${side}:${String(offset)}`}>
      {pieces.map((p, i) => (
        <Solid key={i} material={materials.trim} {...p} castShadow={false} />
      ))}
      <mesh geometry={GEOMETRIES.box} material={materials.window} position={glass.position} scale={glass.scale} />
    </group>
  );
}

function Floor() {
  const { materials } = useFloorScene();
  return (
    <mesh geometry={GEOMETRIES.plane} material={materials.floor} rotation-x={-Math.PI / 2} scale={[FLOOR.width, FLOOR.depth, 1]} receiveShadow />
  );
}

/** `deskPendants` hangs a linear pendant over each workstation slot (the project floors, not mission control). */
function Ceiling({ deskPendants }: { deskPendants: boolean }) {
  const { materials, sky } = useFloorScene();
  const lampsOn = sky.lampsOn;
  const fixtures = useMemo(() => {
    const f = materials.ceilingFixtures;
    return [
      ...ceilingParts(f, CEILING_LAMPS, PANEL_LAMPS),
      ...(deskPendants ? pendantParts({ body: f.pendantBody, cable: f.pendantBody, diffuser: f.pendantDiffuser }, DESK_SLOTS) : []),
      // Each pendant's warm pool on the desk below it, so the light isn't flat across the rows.
      ...(deskPendants
        ? DESK_SLOTS.flatMap((d): Part[] => [
            { geometry: 'plane', material: materials.deskPool, position: [d.x, DESK.height + 0.004, d.z], rotation: [-Math.PI / 2, 0, 0], scale: [2.0, 1.2, 1], castShadow: false },
            { geometry: 'plane', material: materials.deskPool, position: [d.x, 0.008, d.z], rotation: [-Math.PI / 2, 0, 0], scale: [3.2, 2.4, 1], castShadow: false },
          ])
        : []),
    ];
  }, [materials, deskPendants]);
  return (
    <group name="ceiling">
      {/* Faces down: invisible from the overview camera above. */}
      {/* It also shades the room from the sun, so sunlight comes in only through the windows. */}
      <mesh geometry={GEOMETRIES.plane} material={materials.ceiling} rotation-x={Math.PI / 2} position-y={WALL.height} scale={[FLOOR.width + T * 2, FLOOR.depth + T * 2, 1]} castShadow />
      <Merged parts={fixtures} />
      <Bulkheads />
      {/* Lit diffusers join the glow layer after dark. */}
      {PANEL_LAMPS.map((p) => (
        <mesh key={`${String(p.x)}:${String(p.z)}`} ref={glowLayerWhen(lampsOn)} geometry={GEOMETRIES.plane} material={materials.ceilingFixtures.panel} rotation-x={Math.PI / 2} position={[p.x, PANEL_Y, p.z]} scale={[LAMP_PANEL.width, LAMP_PANEL.depth, 1]} />
      ))}
      {lampsOn &&
        CEILING_LAMPS.map((p) => (
          <mesh key={`${String(p.x)}:${String(p.z)}`} geometry={GEOMETRIES.plane} material={materials.lampPool} rotation-x={-Math.PI / 2} position={[p.x, 0.02, p.z]} scale={[4.2, 4.2, 1]} />
        ))}
    </group>
  );
}

/**
 * A white plaster bulkhead round the room's edge with a warm linear light along
 * its inner edge (photo 1). Faces only point into the room, so the overview from
 * above still looks straight in.
 */
function Bulkheads() {
  const { materials } = useFloorScene();
  const [w, d] = [FLOOR.width, FLOOR.depth];
  const y = WALL.height - BULKHEAD.drop;
  const b = BULKHEAD.width;
  const bands: { x: number; z: number; length: number; rotationY: number }[] = [
    { x: 0, z: -d / 2 + b / 2, length: w, rotationY: 0 },
    { x: 0, z: d / 2 - b / 2, length: w, rotationY: Math.PI },
    { x: -w / 2 + b / 2, z: 0, length: d - b * 2, rotationY: Math.PI / 2 },
    { x: w / 2 - b / 2, z: 0, length: d - b * 2, rotationY: -Math.PI / 2 },
  ];
  return (
    <group name="bulkheads">
      {bands.map((band) => (
        <group
          key={band.rotationY}
          position={[band.x, 0, band.z]}
          rotation-y={band.rotationY}
        >
          {/* Underside, then the inner face, then the light strip tucked along it. */}
          <mesh
            geometry={GEOMETRIES.plane}
            material={materials.bulkhead}
            rotation-x={Math.PI / 2}
            position-y={y}
            scale={[band.length, b, 1]}
          />
          <mesh
            geometry={GEOMETRIES.plane}
            material={materials.bulkhead}
            position={[0, y + BULKHEAD.drop / 2, b / 2]}
            scale={[band.length - b * 2, BULKHEAD.drop, 1]}
          />
          <Cove
            position={[0, y + 0.012, b / 2 + 0.012]}
            length={band.length - b * 2 - 0.2}
            wash={0}
          />
        </group>
      ))}
    </group>
  );
}

/** A rounded, colour-blocked rug: a deep field inside a thin border in the full colour. Zones carry no printed names: signs and the overview say where things are. */
function ZoneRug({ zone }: { zone: Zone }) {
  const { floor } = useFloorScene();
  const rug = ZONE_RUG[zone.id];
  if (!rug) return null;
  const { width, depth } = zone.size;
  const [iw, id] = [width - RUG_BORDER * 2, depth - RUG_BORDER * 2];
  if (rug.color === 'streaked') {
    return (
      <group
        name={`zone:${zone.id}`}
        position={[zone.center.x, 0, zone.center.z]}
      >
        <mesh
          geometry={roundedRug(width, depth, rug.radius)}
          material={streakedCarpet(width, depth)}
          position-y={0.008}
          receiveShadow
        />
      </group>
    );
  }
  const color = rug.color === 'accent' ? floor.theme.scene.rug : rug.color;
  return (
    <group
      name={`zone:${zone.id}`}
      position={[zone.center.x, 0, zone.center.z]}
    >
      <mesh
        geometry={roundedRug(width, depth, rug.radius)}
        material={carpetMaterial(color, width, depth)}
        position-y={0.006}
        receiveShadow
      />
      <mesh
        geometry={roundedRug(iw, id, rug.radius - RUG_BORDER)}
        material={carpetMaterial(deepen(color, rug.depth), iw, id)}
        position-y={0.01}
        receiveShadow
      />
    </group>
  );
}

/** `zones`: the office's zone rugs and floor labels; off on the ground floor, which has its own plan. */
export function RoomShell({ zones = true }: { zones?: boolean }) {
  return (
    <group name="room">
      <Floor />
      {(['north', 'south', 'east', 'west'] as const).map((side) => (
        <Wall key={side} side={side} />
      ))}
      {WINDOWS.map((w) => (
        <WindowFrame key={`${w.wall}:${String(w.offset)}`} side={w.wall} offset={w.offset} width={w.width} />
      ))}
      {/* Mission control has no workstation rows, so it hangs its own pendants. */}
      <Ceiling deskPendants={zones} />
      <LiftBank />
      <GlassPartitions />
      {zones && <MeetingShell />}
      {zones &&
        ZONES.map((zone) => (
          <ZoneRug key={zone.id} zone={zone} />
        ))}
    </group>
  );
}
