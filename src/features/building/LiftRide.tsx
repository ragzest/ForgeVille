import { useEffect, useState } from 'react';
import { navigationStore, useNavigation } from '../../store/navigation.ts';
import { floorById, levelBadge } from '../../world/building.ts';
import { DOOR_MS, levelsPassed, travelMs } from './liftRide.ts';

type Phase = 'open' | 'moving' | 'opening';

/**
 * The lift ride. Steel doors shut over the office, the new floor loads behind
 * them while the hall lantern counts the levels, and the doors open on it with
 * the visitor standing at the lifts. The floor itself changes at once, so
 * nothing waits on the animation.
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
    // The doors are already shut when the ride starts (the floor behind them
    // has changed): count the levels, then open onto the new floor.
    const frame = window.requestAnimationFrame(() => {
      setLevel(from);
      setPhase('moving');
    });
    const travel = travelMs(from, to);
    levelsPassed(from, to)
      .slice(1)
      .forEach((l, i, all) => {
        at((travel * (i + 1)) / all.length, () => {
          setLevel(l);
        });
      });
    at(travel, () => {
      setPhase('opening');
    });
    at(travel + DOOR_MS + 50, () => {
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
    <div className="lift-ride" data-phase={ride && phase === 'open' ? 'moving' : phase} data-testid="lift-ride" aria-hidden="true">
      <div className="lift-ride-door is-left" />
      <div className="lift-ride-door is-right" />
      <div className="lift-ride-lantern">
        <span className={`lift-ride-arrow is-${going}`}>{going === 'up' ? '▲' : '▼'}</span>
        <span className="lift-ride-level">{levelBadge(level)}</span>
        {destination && <span className="lift-ride-name">{destination.theme.name}</span>}
      </div>
    </div>
  );
}
