import { afterEach, describe, expect, it } from 'vitest';
import type { OfficeProject } from '../office/officeState.ts';
import { DEFAULT_PROJECT_FLOORS, buildingDirectory, buildingFloors, floorBadge, floorById, levelBadge, setBuildingShape } from './building.ts';
import { liveScreen, liveTeam } from './liveFloor.ts';
import { seedCompany } from '../services/mock/seed.ts';

afterEach(() => {
  setBuildingShape({ projectFloors: DEFAULT_PROJECT_FLOORS, live: false });
});

describe('a building shaped by the projects', () => {
  it('has the demo four floors by default', () => {
    expect(buildingFloors().map(floorBadge)).toEqual(['G', '1', '2', '3', '4', 'R']);
  });

  it('has one floor per project level, with the rooftop on top', () => {
    setBuildingShape({ projectFloors: 2, live: true });
    expect(buildingFloors().map(floorBadge)).toEqual(['G', '1', '2', 'R']);
    expect(floorById('roof').level).toBe(3);
    expect(levelBadge(3)).toBe('R');
    setBuildingShape({ projectFloors: 6, live: true });
    const floors = buildingFloors();
    expect(floors.map(floorBadge)).toEqual(['G', '1', '2', '3', '4', '5', '6', 'R']);
    // Past four, the themes repeat under their own ids.
    expect(floors.map((f) => f.id)).toEqual(['ground', 'workshop', 'greenhouse', 'night-studio', 'ember-forge', 'floor-5', 'floor-6', 'roof']);
    expect(floorById('floor-5').theme.id).toBe('workshop');
  });

  it('seats no simulated team in a live building', () => {
    const snapshot = seedCompany();
    expect(buildingDirectory(snapshot).some((o) => o.project)).toBe(true);
    setBuildingShape({ projectFloors: 2, live: true });
    expect(buildingDirectory(snapshot).map((o) => o.project)).toEqual([null, null]);
  });
});

describe('a live floor', () => {
  const project = {
    id: 'p',
    name: 'ForgeVille',
    desks: [
      {
        id: 'desk:gh:octo',
        agentId: 'octo',
        occupant: 'github-user',
        behaviour: 'unknown',
        tablet: { name: 'octo', role: 'Contributor', project: 'ForgeVille', status: 'working', statusLabel: 'In Progress', activity: 'Opened a pull request', task: { key: '#7', title: 'Add lifts', url: null }, stage: null, pullRequest: null, source: 'github' },
      },
    ],
  } as unknown as OfficeProject;

  it('seats each person GitHub shows on open work at their own desk', () => {
    expect(liveTeam(project)).toEqual([{ id: 'gh:octo', name: 'octo' }]);
  });

  it('shows what they are on, without inventing a CLI session', () => {
    const screen = liveScreen(seedCompany(), project, 'gh:octo');
    expect(screen.mode).toBe('screensaver');
    expect(screen.caption).toEqual(['octo', '#7 Add lifts']);
  });
});
