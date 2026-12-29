import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_NAVIGATION, navigationStore } from '../../store/navigation.ts';
import { LiftRide } from './LiftRide.tsx';
import { DOOR_MS, FLOOR_MS, levelsPassed, travelMs } from './liftRide.ts';

beforeEach(() => {
  navigationStore.setState(INITIAL_NAVIGATION);
});

describe('lift ride timing', () => {
  it('lists the floors the lantern passes, both ways', () => {
    expect(levelsPassed(1, 4)).toEqual([1, 2, 3, 4]);
    expect(levelsPassed(3, 2)).toEqual([3, 2]);
  });

  it('takes longer the more floors it passes', () => {
    expect(travelMs(1, 2)).toBe(FLOOR_MS);
    expect(travelMs(4, 1)).toBe(3 * FLOOR_MS);
  });
});

describe('rideTo', () => {
  it('changes floor at once when nothing plays the ride', () => {
    navigationStore.getState().rideTo('night-studio');
    expect(navigationStore.getState().floor).toBe('night-studio');
    expect(navigationStore.getState().ride).toBeNull();
  });

  it('starts a ride when the lift animation is on, and changes floor on arrival', () => {
    const nav = () => navigationStore.getState();
    nav().setLiftAnimated(true);
    nav().rideTo('greenhouse');
    expect(nav().floor).toBe('workshop');
    expect(nav().ride).toMatchObject({ from: 'workshop', to: 'greenhouse' });
    // Another floor before arrival: the car goes there instead.
    nav().rideTo('ember-forge');
    expect(nav().ride).toMatchObject({ from: 'workshop', to: 'ember-forge', seq: 1 });
    nav().arrive();
    expect(nav().floor).toBe('ember-forge');
    expect(nav().arrivalSeq).toBe(1);
    // Another floor after arrival, while the doors open: a new ride from here.
    nav().rideTo('greenhouse');
    expect(nav().ride).toMatchObject({ from: 'ember-forge', to: 'greenhouse', seq: 2 });
    nav().arrive();
    expect(nav().floor).toBe('greenhouse');
    nav().finishRide();
    expect(nav().ride).toBeNull();
  });

  it('finishes a ride at once when the animation goes away mid-ride', () => {
    const nav = () => navigationStore.getState();
    nav().setLiftAnimated(true);
    nav().rideTo('ember-forge');
    nav().setLiftAnimated(false);
    expect(nav().floor).toBe('ember-forge');
    expect(nav().ride).toBeNull();
  });
});

describe('LiftRide', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shuts the doors, counts the floors, arrives, and opens again', () => {
    render(<LiftRide />);
    expect(screen.queryByTestId('lift-ride')).not.toBeInTheDocument();
    act(() => {
      navigationStore.getState().rideTo('night-studio');
    });
    const overlay = screen.getByTestId('lift-ride');
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(overlay).toHaveAttribute('data-phase', 'closing');
    act(() => {
      vi.advanceTimersByTime(DOOR_MS + FLOOR_MS);
    });
    expect(overlay).toHaveAttribute('data-phase', 'moving');
    expect(overlay).toHaveTextContent('2');
    expect(navigationStore.getState().floor).toBe('workshop');
    act(() => {
      vi.advanceTimersByTime(FLOOR_MS);
    });
    expect(navigationStore.getState().floor).toBe('night-studio');
    expect(overlay).toHaveAttribute('data-phase', 'opening');
    expect(overlay).toHaveTextContent('3');
    act(() => {
      vi.advanceTimersByTime(DOOR_MS + 100);
    });
    expect(navigationStore.getState().ride).toBeNull();
    expect(screen.queryByTestId('lift-ride')).not.toBeInTheDocument();
  });

  it('turns rides back to instant when it unmounts', () => {
    const { unmount } = render(<LiftRide />);
    expect(navigationStore.getState().liftAnimated).toBe(true);
    unmount();
    expect(navigationStore.getState().liftAnimated).toBe(false);
  });
});
