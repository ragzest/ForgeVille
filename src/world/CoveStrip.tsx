import { COVE_WARM, coveWash } from "./cove.ts";
import { onGlowLayer } from "./glow.ts";
import { GEOMETRIES, glow } from "./materials.ts";

/**
 * Hidden warm light, faked cheaply (style guide v4): a thin glowing strip on
 * the glow layer, and a soft additive wash that fades down the surface below
 * it. No real light, so a room can have dozens. Reusable for ceiling coves,
 * shelf strips, and curved slat walls.
 */
export interface CoveProps {
  /** Centre of the strip. */
  readonly position: readonly [number, number, number];
  readonly length: number;
  /** Turn about y: 0 runs the strip along x with its wash facing +z. */
  readonly rotationY?: number;
  /** How far the wash fades down the surface, metres. 0 draws the strip alone. */
  readonly wash?: number;
  readonly strength?: number;
  readonly color?: string;
}

/** One warm strip of hidden light and its wash on the surface below. */
export function Cove({
  position,
  length,
  rotationY = 0,
  wash: drop = 0.8,
  strength = 0.35,
  color = COVE_WARM,
}: CoveProps) {
  return (
    <group
      position={[position[0], position[1], position[2]]}
      rotation-y={rotationY}
    >
      {/* One-sided, facing +z, so it vanishes from behind (the overview looks in over the walls). */}
      <mesh
        ref={onGlowLayer}
        geometry={GEOMETRIES.plane}
        material={glow(color)}
        scale={[length, 0.018, 1]}
      />
      {drop > 0 && (
        <mesh
          geometry={GEOMETRIES.plane}
          material={coveWash(color, strength)}
          position={[0, -drop / 2, 0.002]}
          scale={[length, drop, 1]}
          renderOrder={2}
        />
      )}
    </group>
  );
}
