import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentsSnapshot } from '../../agents/api.ts';
import { DEFAULT_LIMITS } from '../../agents/limits.ts';
import { newTask } from '../../agents/machine.ts';
import { agentsRunnerStore } from '../../office/agentsRunner.ts';
import { projectsStore } from '../../office/projectsStore.ts';
import { repoSyncStore } from '../../office/repoSync.ts';
import { INITIAL_INTERACTION, interactionStore } from '../../store/interaction.ts';
import { INITIAL_NAVIGATION, navigationStore } from '../../store/navigation.ts';
import { WorkflowProvider } from '../../store/WorkflowProvider.tsx';
import { LIVE_PROJECT, LIVE_REPOS } from '../../world/board/liveFixture.ts';
import { BOARD_TARGET } from '../board/openBoard.ts';
import { InteractionPanel } from '../navigation/InteractionPanel.tsx';

const at = '2026-12-30T08:00:00Z';
const snapshot = (patch: Partial<AgentsSnapshot> = {}): AgentsSnapshot => ({
  version: 1,
  generatedAt: at,
  agents: [
    { id: 'a1', name: 'Ada', role: 'developer', tool: 'claude', model: null, repo: 'acme/portal', hiredAt: at, hiredBy: 'owner' },
    { id: 'a2', name: 'Rex', role: 'reviewer', tool: 'codex', model: null, repo: 'acme/portal', hiredAt: at, hiredBy: 'owner' },
  ],
  tasks: [
    { ...newTask({ id: 't1', repo: 'acme/portal', title: 'Add a footer', issue: 14, now: at }), stage: 'coding', assignee: 'a1' },
    { ...newTask({ id: 't2', repo: 'acme/portal', title: 'Fix login copy', now: at }), stage: 'needs_you', reason: 'Tests still fail after 2 tries' },
  ],
  projects: [{ repo: 'acme/portal', allowed: true, testCommand: null }],
  limits: DEFAULT_LIMITS,
  stopAll: false,
  usage: { running: 1, startedToday: 2, costUsdToday: 0 },
  ...patch,
});

const command = vi.fn(() => Promise.resolve({ ok: true as const, body: {} }));

beforeEach(() => {
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => null });
  interactionStore.setState(INITIAL_INTERACTION);
  navigationStore.setState(INITIAL_NAVIGATION);
  projectsStore.setState({ projects: [LIVE_PROJECT] });
  repoSyncStore.setState({ repos: LIVE_REPOS });
  agentsRunnerStore.setState({ pairing: { code: 'c', port: 4318 }, status: 'ok', snapshot: snapshot(), command });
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
  agentsRunnerStore.setState({ pairing: null, status: 'off', snapshot: null });
  command.mockClear();
});

const section = () => screen.getByRole('region', { name: 'Tasks for hired agents' });

describe('tasks for hired agents on a live board (RA-03)', () => {
  it('creates a task through the runner', async () => {
    await userEvent.click(within(section()).getByRole('button', { name: 'New task' }));
    await userEvent.type(screen.getByLabelText('What should be done?'), 'Add dark mode');
    await userEvent.type(screen.getByLabelText('Details for the agent (optional)'), 'In settings');
    await userEvent.click(screen.getByRole('button', { name: 'Create task' }));
    expect(command).toHaveBeenCalledWith('/v1/tasks', { repo: 'acme/portal', title: 'Add dark mode', body: 'In settings' });
    expect(screen.queryByLabelText('What should be done?')).toBeNull();
  });

  it('lists tasks with their stage, and stops or retries them', async () => {
    const items = within(section()).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual(['Fix login copyNeeds you · Tests still fail after 2 triesTry again', '#14 Add a footerCoding · AdaStop']);
    await userEvent.click(within(section()).getByRole('button', { name: 'Stop' }));
    expect(command).toHaveBeenCalledWith('/v1/stop', { task: 't1' });
    await userEvent.click(within(section()).getByRole('button', { name: 'Try again' }));
    expect(command).toHaveBeenCalledWith('/v1/requeue', { task: 't2' });
  });

  it('explains what is missing before tasks can run', () => {
    act(() => {
      agentsRunnerStore.setState({ snapshot: snapshot({ projects: [] }) });
    });
    expect(section()).toHaveTextContent('Switch on “Agents may work on this project” under Projects first.');
    expect(within(section()).getByRole('button', { name: 'New task' })).toBeDisabled();
    act(() => {
      agentsRunnerStore.setState({ snapshot: snapshot({ agents: [] }) });
    });
    expect(section()).toHaveTextContent('No developer is hired on this floor yet');
    act(() => {
      agentsRunnerStore.setState({ status: 'offline', snapshot: null });
    });
    expect(section()).toHaveTextContent('Connect the agent runner under Projects');
  });
});
