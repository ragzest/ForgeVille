import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { TaskId } from '../domain/index.ts';
import { DEFAULT_FLOOR, buildingFloors, type FloorId } from '../world/building.ts';
import type { ZoneId } from '../world/layout.ts';

/**
 * How the office is being viewed and where the player was sent. Presentation
 * state only. The world rig reads it inside the frame loop, so changing view
 * or travelling never re-renders the panels.
 */
export type OfficeView = 'walk' | 'overview' | '2d';

export interface NavigationState {
  readonly view: OfficeView;
  /** Which floor of the building the visitor is on. */
  readonly floor: FloorId;
  /** Zone last picked from a zone list, for highlighting. */
  readonly selectedZone: ZoneId | null;
  /** Latest travel request; `seq` lets the rig tell repeat requests apart. */
  readonly travel: { readonly zone: ZoneId; readonly seq: number } | null;
  /** Task picked with "Inspect task", for the board to highlight. */
  readonly selectedTaskId: TaskId | null;
  /** "Follow the clock": the sky follows the scenario time instead of each floor's mood. Off by default. */
  readonly followClock: boolean;
  /** A lift ride in progress, while the lift animation plays it. */
  readonly ride: { readonly from: FloorId; readonly to: FloorId; readonly seq: number } | null;
  /** Bumped when a ride arrives, so the player steps out in front of the lifts. */
  readonly arrivalSeq: number;
  /** True while something on screen can play lift rides (the 3D office, motion allowed). */
  readonly liftAnimated: boolean;
  /** Walking with a shoulder camera behind a visible visitor instead of first person. Off by default. */
  readonly thirdPerson: boolean;
  readonly setView: (view: OfficeView) => void;
  /** Highlights a zone without moving the player (the 2D list). */
  readonly selectZone: (zone: ZoneId) => void;
  /** Selects a zone and walks the player to its anchor in the 3D office. */
  readonly travelTo: (zone: ZoneId) => void;
  readonly selectTask: (taskId: TaskId | null) => void;
  /** Rides the elevator: same spot in the floor plan, different floor. */
  readonly goToFloor: (floor: FloorId) => void;
  /**
   * Takes the lift to a floor: a ride the lift animation plays out, which
   * changes floor while the doors are shut. Without one (2D view, reduced
   * motion, tests) it changes floor at once.
   */
  readonly rideTo: (floor: FloorId) => void;
  /** The doors are open again; the ride is over. */
  readonly finishRide: () => void;
  readonly setLiftAnimated: (on: boolean) => void;
  readonly setFollowClock: (on: boolean) => void;
  readonly setThirdPerson: (on: boolean) => void;
}

export const INITIAL_NAVIGATION = {
  view: 'walk',
  floor: DEFAULT_FLOOR,
  selectedZone: null,
  travel: null,
  selectedTaskId: null,
  followClock: false,
  ride: null,
  arrivalSeq: 0,
  liftAnimated: false,
  thirdPerson: false,
} as const;

/** Dev only: `?floor=roof` (any floor id) starts on that floor, for screenshots. */
function debugFloor(): FloorId | null {
  if (!import.meta.env.DEV || typeof window === 'undefined' || import.meta.env.MODE === 'test') return null;
  const raw = new URLSearchParams(window.location.search).get('floor');
  return raw && buildingFloors().some((f) => f.id === raw) ? (raw as FloorId) : null;
}

export function createNavigationStore() {
  return createStore<NavigationState>()((set, get) => ({
    ...INITIAL_NAVIGATION,
    floor: debugFloor() ?? INITIAL_NAVIGATION.floor,
    setView: (view) => {
      if (get().view !== view) set({ view });
    },
    selectZone: (zone) => {
      set({ selectedZone: zone });
    },
    travelTo: (zone) => {
      const seq = (get().travel?.seq ?? 0) + 1;
      set({ selectedZone: zone, travel: { zone, seq }, view: 'walk' });
    },
    selectTask: (taskId) => {
      if (get().selectedTaskId !== taskId) set({ selectedTaskId: taskId });
    },
    goToFloor: (floor) => {
      if (get().floor !== floor) set({ floor });
    },
    rideTo: (floor) => {
      const { floor: current, liftAnimated, arrivalSeq } = get();
      if (current === floor) return;
      if (!liftAnimated) {
        // Still a lift: the visitor steps out at the lifts, even without the ride.
        set({ floor, arrivalSeq: get().arrivalSeq + 1 });
        return;
      }
      // The floor changes at once, behind shut doors: the new floor loads
      // while the lantern counts the levels, and the doors open onto it.
      // A new floor mid-ride simply starts a new ride from here.
      set({ floor, arrivalSeq: arrivalSeq + 1, ride: { from: current, to: floor, seq: arrivalSeq + 1 } });
    },
    finishRide: () => {
      if (get().ride) set({ ride: null });
    },
    setLiftAnimated: (on) => {
      if (get().liftAnimated === on) return;
      // Leaving mid-ride (2D view, motion turned off) finishes the ride at once.
      set(on || !get().ride ? { liftAnimated: on } : { liftAnimated: on, ride: null });
    },
    setFollowClock: (on) => {
      if (get().followClock !== on) set({ followClock: on });
    },
    setThirdPerson: (on) => {
      if (get().thirdPerson !== on) set({ thirdPerson: on });
    },
  }));
}

export const navigationStore = createNavigationStore();

export function useNavigation<T>(selector: (state: NavigationState) => T): T {
  return useStore(navigationStore, selector);
}
