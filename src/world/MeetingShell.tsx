import { useMemo } from 'react';
import { onGlowLayer } from './glow.ts';
import { FLOOR, GLASS_PARTITIONS, MEETING_DISPLAY, WALL } from './layout.ts';
import { GEOMETRIES, WALNUT, glow, herringboneFloor, slatPanel, surface } from './materials.ts';
import { useFloorScene } from './floorScene.ts';
import { Solid } from './Solid.tsx';
import { Cove } from './CoveStrip.tsx';

/**
 * The meeting room's shell (style guide v4, photo 2): walnut slats up the
 * south wall that curve over into a slatted ceiling, a warm strip along the
 * curve, a recessed niche for the display, two linear lights, and an oak
 * herringbone floor. Furniture and the rug belong to the props thread.
 */
const north = GLASS_PARTITIONS.find((p) => p.id === 'meeting-north')?.from.z ?? 3.4;
const east = GLASS_PARTITIONS.find((p) => p.id === 'meeting-east')?.from.x ?? -4.9;
const west = -FLOOR.width / 2;
const south = FLOOR.depth / 2;

/** The slat ceiling's height, the curve's radius, and how many flat facets draw it. */
const CEILING_Y = WALL.height - 0.16;
const CURVE = { radius: 0.55, facets: 6 } as const;
const SLAT_DEPTH = 0.016;
const SKIRT = 0.1;

const NICHE = { back: surface('#1c1d20', 'matte') } as const;

export function MeetingShell() {
  const { floor } = useFloorScene();
  const width = east - west;
  const cx = (east + west) / 2;
  const springY = CEILING_Y - CURVE.radius;
  const wallH = springY - SKIRT;
  const facets = useMemo(() => {
    const out: { y: number; z: number; tilt: number; height: number }[] = [];
    const step = Math.PI / 2 / CURVE.facets;
    for (let i = 0; i < CURVE.facets; i++) {
      const mid = step * (i + 0.5);
      // θ = 0 at the wall, π/2 at the ceiling; the curve's centre is out in the room.
      out.push({
        z: south - SLAT_DEPTH - CURVE.radius + CURVE.radius * Math.cos(mid),
        y: springY + CURVE.radius * Math.sin(mid),
        tilt: Math.PI - mid,
        height: 2 * CURVE.radius * Math.sin(step / 2) + 0.004,
      });
    }
    return out;
  }, [springY]);
  const ceilingDepth = south - SLAT_DEPTH - CURVE.radius - north;
  const display = MEETING_DISPLAY;
  const endDepth = south - SLAT_DEPTH - north;
  return (
    <group name="meeting-shell">
      {/* Herringbone over the room's floor, under the rug. */}
      <mesh geometry={GEOMETRIES.plane} material={herringboneFloor(width, south - north)} rotation-x={-Math.PI / 2} position={[cx, 0.003, (north + south) / 2]} scale={[width, south - north, 1]} receiveShadow />
      {/* Slats up the wall, round the curve, and across the ceiling. */}
      <mesh geometry={GEOMETRIES.plane} material={slatPanel(floor.theme, width, wallH)} rotation-x={Math.PI} position={[cx, SKIRT + wallH / 2, south - SLAT_DEPTH]} scale={[width, wallH, 1]} />
      {/* The west end is solid slats too (photo 2), closing the building's window there; the dark backing keeps the sun out. */}
      <Solid material={NICHE.back} position={[west + 0.006, CEILING_Y / 2, (north + south) / 2]} scale={[0.012, CEILING_Y, south - north]} />
      <mesh geometry={GEOMETRIES.plane} material={slatPanel(floor.theme, endDepth, CEILING_Y - SKIRT)} rotation-y={Math.PI / 2} position={[west + SLAT_DEPTH, SKIRT + (CEILING_Y - SKIRT) / 2, north + endDepth / 2]} scale={[endDepth, CEILING_Y - SKIRT, 1]} />
      {facets.map((f) => (
        <mesh key={f.tilt} geometry={GEOMETRIES.plane} material={slatPanel(floor.theme, width, f.height)} rotation-x={f.tilt} position={[cx, f.y, f.z]} scale={[width, f.height, 1]} />
      ))}
      <mesh geometry={GEOMETRIES.plane} material={slatPanel(floor.theme, width, ceilingDepth, WALNUT)} rotation-x={Math.PI / 2} position={[cx, CEILING_Y, north + ceilingDepth / 2]} scale={[width, ceilingDepth, 1]} />
      <Solid material={NICHE.back} position={[cx, SKIRT / 2, south - 0.01]} scale={[width, SKIRT, 0.02]} castShadow={false} />
      {/* Warm light where the slats start to curve, washing down the wall. */}
      <Cove position={[cx, springY, south - SLAT_DEPTH - 0.01]} length={width - 0.3} rotationY={Math.PI} wash={1.6} strength={0.28} />
      {/* The display sits in a dark recess framed in walnut. */}
      <group position={[display.x, display.y, south - SLAT_DEPTH - 0.004]} rotation-y={Math.PI}>
        <mesh geometry={GEOMETRIES.plane} material={NICHE.back} scale={[display.width + 0.5, display.height + 0.55, 1]} position-y={-0.05} />
        <Solid material={surface(WALNUT, 'satin')} position={[0, -display.height / 2 - 0.32, 0.06]} scale={[display.width + 0.5, 0.04, 0.14]} />
      </group>
      {/* Two linear lights set into the slat ceiling, over the table. */}
      {[north + ceilingDepth * 0.35, north + ceilingDepth * 0.7].map((z) => (
        <mesh key={z} ref={onGlowLayer} geometry={GEOMETRIES.plane} material={glow('#fff1de')} rotation-x={Math.PI / 2} position={[display.x, CEILING_Y - 0.004, z]} scale={[1.8, 0.05, 1]} />
      ))}
    </group>
  );
}
