import { CLOCKS, onWall } from './decor.ts';
import type { ModelPlacement } from './lounge.ts';

/** Diameter of the Poly Haven wall clock as authored, in metres. */
const MODEL_DIAMETER = 0.32;

/**
 * The wall clocks as placements of the real `wall_clock` model, scaled to the
 * size in `CLOCKS`. The model faces +z with its back at z = 0, like `onWall`.
 */
export function wallClockPlacements(): ModelPlacement[] {
  return CLOCKS.map((c) => {
    const { position, rotationY = 0 } = onWall(c.side, c.along, c.y);
    // A few millimetres off the wall so the back does not flicker against it.
    const out = 0.004;
    return {
      model: 'wall_clock',
      x: position[0] + Math.sin(rotationY) * out,
      y: position[1],
      z: position[2] + Math.cos(rotationY) * out,
      rotationY,
      scale: c.width / MODEL_DIAMETER,
    };
  });
}
