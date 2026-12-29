import { useEffect } from 'react';
import { useOfficeState } from '../../office/useOfficeState.ts';
import { DEFAULT_PROJECT_FLOORS, setBuildingShape } from '../../world/building.ts';

/**
 * Keeps the building in step with the user's projects. The demo keeps its
 * four floors. A live building has one floor per project level (gaps stay
 * vacant), with mission control below and the rooftop on top.
 */
export function useBuildingSync(): void {
  const office = useOfficeState();
  const live = office.mode === 'live';
  const projectFloors = live ? office.floors.filter((f) => f.kind === 'project').length : DEFAULT_PROJECT_FLOORS;
  useEffect(() => {
    setBuildingShape({ projectFloors, live });
  }, [projectFloors, live]);
}
