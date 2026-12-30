import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { projectsStore } from '../../office/projectsStore.ts';
import { repoSyncStore } from '../../office/repoSync.ts';
import { INITIAL_INTERACTION, interactionStore } from '../../store/interaction.ts';
import { INITIAL_NAVIGATION, navigationStore } from '../../store/navigation.ts';
import { WorkflowProvider } from '../../store/WorkflowProvider.tsx';
import { LIVE_PROJECT, LIVE_REPOS } from '../../world/board/liveFixture.ts';
import { InteractionPanel } from '../navigation/InteractionPanel.tsx';
import { BOARD_TARGET } from './openBoard.ts';

const panel = () => screen.getByRole('dialog', { name: 'Kanban board' });
const column = (label: string) => within(panel()).getByRole('region', { name: new RegExp(`^${label} ·`) });

beforeEach(() => {
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });
  interactionStore.setState(INITIAL_INTERACTION);
  navigationStore.setState(INITIAL_NAVIGATION);
  projectsStore.setState({ projects: [LIVE_PROJECT] });
  repoSyncStore.setState({ repos: LIVE_REPOS });
  render(
    <WorkflowProvider>
      <InteractionPanel />
    </WorkflowProvider>,
  );
  act(() => {
    interactionStore.getState().activate(BOARD_TARGET);
  });
});

afterEach(() => {
  projectsStore.setState({ projects: [] });
  repoSyncStore.setState({ repos: {} });
});

describe('the board on a live GitHub project', () => {
  it('shows the repo, its sync, and real issues and pull requests in six columns', () => {
    expect(panel()).toHaveTextContent('Customer Portal · acme/portal');
    expect(screen.getByTestId('board-sync')).toHaveTextContent(/^Synced from GitHub/);
    expect(within(panel()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent).filter((t) => t !== 'Tasks for agents')).toEqual([
      'Backlog · 1',
      'Ready · 1',
      'In Progress · 1',
      'In Review · 1',
      'Done · 1',
      'Blocked · 1',
    ]);
    const auth = within(column('In Review')).getByRole('button');
    expect(auth).toHaveTextContent('#1PR #10Implement authentication UI');
    expect(auth).toHaveTextContent('riya');
    expect(auth).toHaveTextContent('High · In Review');
  });

  it('is read-only: no score, no dragging', () => {
    expect(screen.queryByTestId('board-score')).toBeNull();
    expect(within(column('Backlog')).getByRole('button')).toHaveAttribute('draggable', 'false');
    expect(panel()).toHaveTextContent('Live from GitHub and read-only');
  });

  it('opens a card with links to the issue and its pull request', async () => {
    await userEvent.click(within(column('In Review')).getByRole('button'));
    const detail = within(panel()).getByRole('region', { name: '#1 · Implement authentication UI' });
    expect(detail).toHaveTextContent('Customer Portal');
    expect(detail).toHaveTextContent('Open #10 · Auth UI: login and sign-up forms · by riya');
    expect(within(detail).getByRole('link', { name: 'Open pull request #10' })).toHaveAttribute('href', 'https://github.com/acme/portal/pull/10');
    expect(within(detail).getByRole('link', { name: 'Open #1 on GitHub' })).toHaveAttribute('href', 'https://github.com/acme/portal/issues/1');
    expect(within(detail).getByRole('link', { name: 'riya' })).toHaveAttribute('href', 'https://github.com/riya');
  });

  it('says so when a card has no priority label or pull request', async () => {
    await userEvent.click(within(column('Backlog')).getByRole('button'));
    const detail = within(panel()).getByRole('region', { name: '#3 · Audit log export' });
    expect(detail).toHaveTextContent('No priority label');
    expect(detail).toHaveTextContent('None linked');
    expect(detail).toHaveTextContent('Nobody yet');
  });
});
