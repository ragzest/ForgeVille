import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import type { TaskId } from '../domain/index.ts';
import { DEFAULT_FLOOR, type FloorId } from '../world/building.ts';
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
  /** The ride reached its floor: change floor and step out at the lifts. */
  readonly arrive: () => void;
  /** The doors are open again; the ride is over. */
  readonly finishRide: () => void;
  readonly setLiftAnimated: (on: boolean) => void;
  readonly setFollowClock: (on: boolean) => void;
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
} as const;

export function createNavigationStore() {
  return createStore<NavigationState>()((set, get) => ({
    ...INITIAL_NAVIGATION,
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
      const { floor: current, ride, liftAnimated, arrivalSeq } = get();
      if (ride) {
        // A new floor mid-ride: before the doors open, the car just goes there
        // instead; once it has arrived, a new ride starts from here.
        if (ride.to === floor) return;
        set({ ride: current === ride.from && arrivalSeq < ride.seq ? { ...ride, to: floor } : { from: current, to: floor, seq: arrivalSeq + 1 } });
        return;
      }
      if (current === floor) return;
      if (!liftAnimated) {
        set({ floor });
        return;
      }
      set({ ride: { from: current, to: floor, seq: get().arrivalSeq + 1 } });
    },
    arrive: () => {
      const { ride, arrivalSeq } = get();
      if (ride) set({ floor: ride.to, arrivalSeq: arrivalSeq + 1 });
    },
    finishRide: () => {
      if (get().ride) set({ ride: null });
    },
    setLiftAnimated: (on) => {
      if (get().liftAnimated === on) return;
      // Leaving mid-ride (2D view, motion turned off) finishes the ride at once.
      const ride = get().ride;
      set(on || !ride ? { liftAnimated: on } : { liftAnimated: on, ride: null, floor: ride.to });
    },
    setFollowClock: (on) => {
      if (get().followClock !== on) set({ followClock: on });
    },
  }));
}

export const navigationStore = createNavigationStore();

export function useNavigation<T>(selector: (state: NavigationState) => T): T {
  return useStore(navigationStore, selector);
}
