import { Suspense, useMemo } from 'react';
import { assetUrl } from './assets.ts';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel } from './lounge.ts';
import { wallClockPlacements } from './wallClocks.ts';

/** The real wall clocks, loaded after the room appears. */
export function WallClocks() {
  const placements = useMemo(() => byModel(wallClockPlacements())[0]?.[1] ?? [], []);
  return (
    <Suspense fallback={null}>
      <InstancedModel url={assetUrl('decor', 'wall_clock')} placements={placements} castShadow={false} />
    </Suspense>
  );
}
