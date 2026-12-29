import { useEffect, useState } from 'react';
import { navigationStore, useNavigation } from '../../store/navigation.ts';
import { floorById } from '../../world/building.ts';
import { DOOR_MS, levelsPassed, travelMs } from './liftRide.ts';

type Phase = 'open' | 'closing' | 'moving' | 'opening';

/**
 * The lift ride. Steel doors slide shut over the office, the hall lantern
 * counts the floors, the floor changes while the doors are shut, and the
 * doors open on the new floor with the visitor standing at the lifts.
 * Mounted only with the 3D office and motion allowed; otherwise rides are
 * instant (see `rideTo`). Purely visual, so hidden from assistive tech: the
 * floor banner announces the arrival.
 */
export function LiftRide() {
  const ride = useNavigation((s) => s.ride);
  const [phase, setPhase] = useState<Phase>('open');
  const [level, setLevel] = useState(1);

  useEffect(() => {
    const { setLiftAnimated } = navigationStore.getState();
    setLiftAnimated(true);
    return () => {
      setLiftAnimated(false);
    };
  }, []);

  useEffect(() => {
    if (!ride) return;
    const from = floorById(ride.from).level;
    const to = floorById(ride.to).level;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    // Next frame, so the doors render open first and then slide shut.
    const frame = window.requestAnimationFrame(() => {
      setLevel(from);
      setPhase('closing');
    });
    const travel = travelMs(from, to);
    at(DOOR_MS, () => {
      setPhase('moving');
    });
    levelsPassed(from, to)
      .slice(1)
      .forEach((l, i, all) => {
        at(DOOR_MS + (travel * (i + 1)) / all.length, () => {
          setLevel(l);
        });
      });
    at(DOOR_MS + travel, () => {
      navigationStore.getState().arrive();
      setPhase('opening');
    });
    at(DOOR_MS * 2 + travel + 50, () => {
      setPhase('open');
      navigationStore.getState().finishRide();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      for (const t of timers) window.clearTimeout(t);
    };
  }, [ride]);

  if (!ride && phase === 'open') return null;
  const going = ride ? (floorById(ride.to).level > floorById(ride.from).level ? 'up' : 'down') : 'up';
  const destination = ride ? floorById(ride.to) : null;
  return (
    <div className="lift-ride" data-phase={phase} data-testid="lift-ride" aria-hidden="true">
      <div className="lift-ride-door is-left" />
      <div className="lift-ride-door is-right" />
      <div className="lift-ride-lantern">
        <span className={`lift-ride-arrow is-${going}`}>{going === 'up' ? '▲' : '▼'}</span>
        <span className="lift-ride-level">{level}</span>
        {destination && <span className="lift-ride-name">{destination.theme.name}</span>}
      </div>
    </div>
  );
}
