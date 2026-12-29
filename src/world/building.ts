import { missionControlMetrics, projectSnapshot, type Agent, type Project, type Task, type WorkflowSnapshot } from '../domain/index.ts';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { FLOOR_THEMES, FLOOR_THEME_IDS, type FloorTheme, type FloorThemeId } from '../ui/themes.ts';

/**
 * The ForgeVille building: a stack of floors that share one floor plan
 * (`layout.ts`) and differ by theme. Projects move in from the ground up, one
 * per floor, in snapshot order. Floors without a project are vacant: the
 * furniture is there, nobody works there, and nothing on them is interactive.
 *
 * Presentation only. Which floor a project sits on is derived, never stored
 * in the snapshot.
 */

/** Levels 1-4 keep their theme names; higher project floors are `floor-5`, `floor-6`, ... */
export type FloorId = FloorThemeId | 'ground' | 'roof' | `floor-${number}`;

/** Mission control on the ground floor, project floors above it, and a rooftop terrace on top. */
export type FloorKind = 'mission-control' | 'project' | 'rooftop';

export interface Floor {
  readonly id: FloorId;
  readonly kind: FloorKind;
  /** 0 is the ground floor (mission control); project floors start at 1. */
  readonly level: number;
  readonly theme: FloorTheme;
}

/** The demo building's project floor count; live buildings have one per project level. */
export const DEFAULT_PROJECT_FLOORS = 4;

/** Project floor at a level: the four themes repeat going up. */
export function projectFloor(level: number): Floor {
  const themeId = FLOOR_THEME_IDS[(level - 1) % FLOOR_THEME_IDS.length] ?? 'workshop';
  return { id: level <= FLOOR_THEME_IDS.length ? themeId : (`floor-${String(level)}` as FloorId), kind: 'project', level, theme: FLOOR_THEMES[themeId] };
}

const projectFloorsOf = (count: number): Floor[] => Array.from({ length: Math.max(1, count) }, (_, i) => projectFloor(i + 1));

/** The demo building's project floors, bottom to top. */
export const FLOORS: readonly Floor[] = projectFloorsOf(DEFAULT_PROJECT_FLOORS);

/**
 * The ground floor: mission control for the CEO and the owner. It shares the
 * workshop's materials (same cache key), with its own name and a brass accent.
 */
export const GROUND_FLOOR: Floor = {
  id: 'ground',
  kind: 'mission-control',
  level: 0,
  theme: {
    ...FLOOR_THEMES.workshop,
    name: 'Mission control',
    tagline: 'The CEO and owner see every project from here.',
    accent: '#c9a15a',
    accentDeep: '#8f6d33',
    onAccent: '#1f1608',
    accentSoft: '#f3e8d2',
  },
};

/** The rooftop terrace: open sky, the city all round, and an infinity pool. */
export const ROOFTOP: Floor = {
  id: 'roof',
  kind: 'rooftop',
  level: FLOORS.length + 1,
  theme: {
    ...FLOOR_THEMES.greenhouse,
    name: 'Rooftop',
    tagline: 'Deck, loungers, a bar, and an infinity pool over the city.',
    accent: '#38a7c9',
    accentDeep: '#1f7896',
    onAccent: '#06212b',
    accentSoft: '#d3eef6',
  },
};

function rooftopAt(level: number): Floor {
  return level === ROOFTOP.level ? ROOFTOP : { ...ROOFTOP, level };
}

/**
 * How many project floors the building has, and whether it shows live
 * projects. Set from OfficeState (`BuildingSync`): the demo keeps four
 * floors; a live building has one floor per project level, and no
 * simulated team works in it.
 */
export interface BuildingShape {
  readonly projectFloors: number;
  readonly live: boolean;
}

export const buildingStore = createStore<BuildingShape>(() => ({ projectFloors: DEFAULT_PROJECT_FLOORS, live: false }));

export function setBuildingShape(shape: BuildingShape): void {
  const now = buildingStore.getState();
  const projectFloors = Math.max(1, Math.round(shape.projectFloors));
  if (now.projectFloors !== projectFloors || now.live !== shape.live) buildingStore.setState({ projectFloors, live: shape.live });
}

const cache = new Map<number, readonly Floor[]>();

/** Every floor the lift serves now, bottom to top. */
export function buildingFloors(projectFloors: number = buildingStore.getState().projectFloors): readonly Floor[] {
  let floors = cache.get(projectFloors);
  if (!floors) {
    const ups = projectFloors === DEFAULT_PROJECT_FLOORS ? FLOORS : projectFloorsOf(projectFloors);
    floors = [GROUND_FLOOR, ...ups, rooftopAt(ups.length + 1)];
    cache.set(projectFloors, floors);
  }
  return floors;
}

/** The current building, re-rendering when its shape changes. */
export function useBuilding(): readonly Floor[] {
  return buildingFloors(useStore(buildingStore, (s) => s.projectFloors));
}

/** Who a floor is for, when no project team works there. */
export function floorAudience(floor: Floor): string | null {
  if (floor.kind === 'mission-control') return 'CEO and owner';
  if (floor.kind === 'rooftop') return 'Open to everyone';
  return null;
}

/** The demo building, bottom to top. */
export const BUILDING: readonly Floor[] = [GROUND_FLOOR, ...FLOORS, ROOFTOP];

/** "G", "1"…"N", "R": the lift button for a level. */
export function levelBadge(level: number, projectFloors: number = buildingStore.getState().projectFloors): string {
  if (level <= 0) return 'G';
  if (level >= projectFloors + 1) return 'R';
  return String(level);
}

/** The lift button for a floor. */
export function floorBadge(floor: Floor): string {
  if (floor.kind === 'rooftop') return 'R';
  if (floor.kind === 'mission-control') return 'G';
  return String(floor.level);
}

export const DEFAULT_FLOOR: FloorId = 'workshop';

/** Storey height, used to drop the outside ground away on upper floors. */
export const STOREY_HEIGHT = 3.6;

const FIRST_FLOOR: Floor = { id: 'workshop', kind: 'project', level: 1, theme: FLOOR_THEMES.workshop };

export function floorById(id: FloorId): Floor {
  return buildingFloors().find((f) => f.id === id) ?? FIRST_FLOOR;
}

export interface FloorOccupancy {
  readonly floor: Floor;
  /** The project on this floor, or null when it is vacant. */
  readonly project: Project | null;
}

/** Every floor with the project that occupies it. Projects beyond the top floor get none. */
export function buildingDirectory(snapshot: Pick<WorkflowSnapshot, 'projects'>): FloorOccupancy[] {
  // A live building shows the user's projects only: no simulated team moves in.
  const live = buildingStore.getState().live;
  return buildingFloors()
    .filter((f) => f.kind === 'project')
    .map((floor, i) => ({ floor, project: live ? null : (snapshot.projects[i] ?? null) }));
}

export function occupantOf(snapshot: Pick<WorkflowSnapshot, 'projects'>, floorId: FloorId): Project | null {
  return buildingDirectory(snapshot).find((o) => o.floor.id === floorId)?.project ?? null;
}

/** "Floor 2 · Greenhouse", "Ground · Mission control", "Rooftop". */
export function floorTitle(floor: Floor): string {
  if (floor.kind === 'mission-control') return `Ground · ${floor.theme.name}`;
  if (floor.kind === 'rooftop') return floor.theme.name;
  return `Floor ${String(floor.level)} · ${floor.theme.name}`;
}

/** The floor a project works on, or null when it has no floor (more projects than floors). */
export function floorOfProject(snapshot: Pick<WorkflowSnapshot, 'projects'>, projectId: string): Floor | null {
  return buildingDirectory(snapshot).find((o) => o.project?.id === projectId)?.floor ?? null;
}

/** The floor an agent works on, through their project. */
export function floorOfAgent(snapshot: Pick<WorkflowSnapshot, 'projects' | 'agents'>, agentId: string): Floor | null {
  const agent = snapshot.agents.find((a) => a.id === agentId);
  return agent ? floorOfProject(snapshot, agent.projectId) : null;
}

/**
 * The snapshot as seen from one floor: only the occupying project's records.
 * A vacant floor sees an empty office. Pure and cached per snapshot, so every
 * view of the floor filters the same store rather than keeping a list of its own.
 */
export function floorSnapshot(snapshot: WorkflowSnapshot, floorId: FloorId): WorkflowSnapshot {
  return projectSnapshot(snapshot, occupantOf(snapshot, floorId)?.id ?? null);
}

/** The agents who work on a floor. */
export function floorAgents(snapshot: WorkflowSnapshot, floorId: FloorId): readonly Agent[] {
  return floorSnapshot(snapshot, floorId).agents;
}

/** The tasks on a floor's board. */
export function floorTasks(snapshot: WorkflowSnapshot, floorId: FloorId): readonly Task[] {
  return floorSnapshot(snapshot, floorId).tasks;
}

export interface FloorSummary {
  readonly activeAgents: number;
  readonly blockedTasks: number;
}

/** What the elevator shows for a floor: the same counts mission control uses, for that floor only. Null when vacant. */
export function floorSummary(snapshot: WorkflowSnapshot, floorId: FloorId): FloorSummary | null {
  if (!occupantOf(snapshot, floorId)) return null;
  const m = missionControlMetrics(floorSnapshot(snapshot, floorId));
  return { activeAgents: m.activeAgents, blockedTasks: m.blockedTasks };
}

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** "3 active agents · ⛔ 1 blocked task", or "… · nothing blocked". */
export function floorSummaryText(summary: FloorSummary): string {
  const blocked = summary.blockedTasks > 0 ? `⛔ ${count(summary.blockedTasks, 'blocked task', 'blocked tasks')}` : 'nothing blocked';
  return `${count(summary.activeAgents, 'active agent', 'active agents')} · ${blocked}`;
}
