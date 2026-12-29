import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { InteractionPanel } from '../features/navigation/InteractionPanel.tsx';
import { useInteractionKeys } from '../features/navigation/useInteractionKeys.ts';
import { INITIAL_INTERACTION, interactionStore } from '../store/interaction.ts';
import { interactionTargets } from '../world/interaction.ts';
import { playerColliders } from '../world/layout.ts';
import { GAME_SPOTS, gameTargets, isGameId } from './catalog.ts';

function Harness() {
  useInteractionKeys();
  return <InteractionPanel />;
}

const toss = { id: 'game:paper-toss', label: 'Paper toss' };

beforeEach(() => {
  interactionStore.setState(INITIAL_INTERACTION);
  localStorage.clear();
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });
});

describe('office mini-games', () => {
  it('opens the game card, pauses walking, and starts a game', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => {
      interactionStore.getState().activate(toss);
    });
    const dialog = await screen.findByRole('dialog', { name: 'Paper toss' });
    expect(dialog).toHaveTextContent('Best 0');
    expect(interactionStore.getState().terminal).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Play' }));
    expect(await screen.findByTestId('game-score')).toHaveTextContent('0');
    expect(screen.getByText('10')).toBeInTheDocument();
  });

  it('E does not restart an open game; Escape closes it and walking resumes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => {
      interactionStore.getState().setFocused(toss);
      interactionStore.getState().activate(toss);
    });
    await user.click(await screen.findByRole('button', { name: 'Play' }));
    await screen.findByTestId('game-score');
    await user.keyboard('e');
    expect(screen.getByTestId('game-score')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(interactionStore.getState().terminal).toBe(false);
  });

  it('opens darts with eight rounds to play', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => {
      interactionStore.getState().activate({ id: 'game:darts', label: 'Darts' });
    });
    await user.click(await screen.findByRole('button', { name: 'Play' }));
    expect(await screen.findByTestId('game-score')).toHaveTextContent('0');
    expect(screen.getByText('Round', { exact: false })).toHaveTextContent('1/8');
  });

  it('opens table tennis at love-all on your serve', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    act(() => {
      interactionStore.getState().activate({ id: 'game:table-tennis', label: 'Table tennis' });
    });
    await user.click(await screen.findByRole('button', { name: 'Play' }));
    expect(await screen.findByTestId('game-score')).toHaveTextContent('0');
    expect(screen.getByText(/Your serve/)).toBeInTheDocument();
  });

  it('every game spot is reachable, solid, and clear of the desks and landmarks', () => {
    const others = interactionTargets([{ id: 'a', name: 'A' }]);
    const colliders = playerColliders();
    for (const spot of GAME_SPOTS) {
      expect(isGameId(spot.id)).toBe(true);
      const f = spot.footprint;
      expect(colliders.some((c) => c.minX <= f.center.x && c.maxX >= f.center.x && c.minZ <= f.center.z && c.maxZ >= f.center.z)).toBe(true);
      for (const o of others) {
        const apart = Math.abs(o.footprint.center.x - f.center.x) > (o.footprint.width + f.width) / 2 || Math.abs(o.footprint.center.z - f.center.z) > (o.footprint.depth + f.depth) / 2;
        expect(apart, `${spot.id} overlaps ${o.id}`).toBe(true);
      }
    }
    expect(gameTargets().map((t) => t.id)).toEqual(GAME_SPOTS.map((g) => g.id));
  });
});
