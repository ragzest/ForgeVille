import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentsSnapshot } from '../../agents/api.ts';
import { DEFAULT_LIMITS } from '../../agents/limits.ts';
import { newTask } from '../../agents/machine.ts';
import { agentsRunnerStore } from '../../office/agentsRunner.ts';
import { projectsStore } from '../../office/projectsStore.ts';
import { INITIAL_INTERACTION, interactionStore } from '../../store/interaction.ts';
import { WorkflowProvider } from '../../store/WorkflowProvider.tsx';
import { LIVE_PROJECT } from '../../world/board/liveFixture.ts';
import { InteractionPanel } from '../navigation/InteractionPanel.tsx';
import { HIRING_TARGET, floorTeams, suggestName } from './hiring.ts';

const at = '2026-12-30T08:00:00Z';
const ada = { id: 'a1', name: 'Ada', role: 'developer' as const, tool: 'claude' as const, model: null, repo: 'acme/portal', hiredAt: at, hiredBy: 'owner' as const };
const snapshot = (patch: Partial<AgentsSnapshot> = {}): AgentsSnapshot => ({
  version: 1,
  generatedAt: at,
  agents: [ada],
  tasks: [
    { ...newTask({ id: 't1', repo: 'acme/portal', title: 'Add a footer', issue: 14, now: at }), stage: 'coding', assignee: 'a1' },
    newTask({ id: 't2', repo: 'acme/portal', title: 'Fix login', now: at }),
  ],
  projects: [{ repo: 'acme/portal', allowed: true, testCommand: null }],
  limits: DEFAULT_LIMITS,
  stopAll: false,
  usage: { running: 1, startedToday: 3, costUsdToday: 0.42 },
  ...patch,
});
const command = vi.fn(() => Promise.resolve({ ok: true as const, body: {} }));
const panel = () => screen.getByRole('dialog', { name: 'Hiring desk' });

beforeEach(() => {
  interactionStore.setState(INITIAL_INTERACTION);
  projectsStore.setState({ projects: [LIVE_PROJECT] });
  agentsRunnerStore.setState({ pairing: { code: 'c', port: 4318 }, status: 'ok', snapshot: snapshot(), command });
  render(
    <WorkflowProvider>
      <InteractionPanel />
    </WorkflowProvider>,
  );
  act(() => {
    interactionStore.getState().activate(HIRING_TARGET);
  });
});

afterEach(() => {
  projectsStore.setState({ projects: [] });
  agentsRunnerStore.setState({ pairing: null, status: 'off', snapshot: null });
  command.mockClear();
});

describe('hiring desk (RA-06)', () => {
  it('shows each floor team, what they do and the open positions', () => {
    const team = within(panel()).getByRole('region', { name: 'Team on Customer Portal' });
    expect(within(team).getByRole('listitem')).toHaveTextContent('AdaDeveloper · Claude CodeCoding #14 · Add a footerLet go');
    expect(team).toHaveTextContent('Open position: Reviewer');
    expect(team).toHaveTextContent('1 task waiting');
    expect(panel()).toHaveTextContent('1 of 2 working · 3 of 10 tasks started today · Claude Code estimate $0.42 today');
  });

  it('hires with a suggested name, lets go, and flips Stop all', async () => {
    const form = within(panel()).getByRole('form', { name: 'Hire an agent' });
    await userEvent.selectOptions(within(form).getByLabelText('Role'), 'reviewer');
    await userEvent.selectOptions(within(form).getByLabelText('Works in'), 'codex');
    await userEvent.click(within(form).getByRole('button', { name: 'Hire' }));
    expect(command).toHaveBeenCalledWith('/v1/hire', { name: 'Bo', role: 'reviewer', tool: 'codex', repo: 'acme/portal' });
    await userEvent.click(within(panel()).getByRole('button', { name: 'Let go' }));
    expect(command).toHaveBeenCalledWith('/v1/fire', { agent: 'a1' });
    await userEvent.click(within(panel()).getByRole('button', { name: 'Stop all agents' }));
    expect(command).toHaveBeenCalledWith('/v1/stop-all', { on: true });
    act(() => {
      agentsRunnerStore.setState({ snapshot: snapshot({ stopAll: true }) });
    });
    expect(panel()).toHaveTextContent('All agents are stopped. Nothing new starts.');
    expect(within(panel()).getByRole('button', { name: 'Let agents work again' })).toBeInTheDocument();
  });

  it('saves limits', async () => {
    await userEvent.click(screen.getByText('Limits'));
    const field = within(panel()).getByLabelText('Agents working at once');
    await userEvent.clear(field);
    await userEvent.type(field, '3');
    await userEvent.click(within(panel()).getByRole('button', { name: 'Save limits' }));
    expect(command).toHaveBeenCalledWith('/v1/limits', { concurrent: 3 });
  });

  it('asks to connect the runner first', () => {
    act(() => {
      agentsRunnerStore.setState({ status: 'offline', snapshot: null });
    });
    expect(panel()).toHaveTextContent('Start npm run agents on your computer and connect it under Projects first.');
  });
});

describe('floor teams', () => {
  it('counts teams only from the snapshot', () => {
    const [team] = floorTeams(snapshot({ agents: [ada, { ...ada, id: 'r1', name: 'Rex', role: 'reviewer' }] }), ['Acme/Portal']);
    expect(team?.openPositions).toEqual([]);
    expect(team?.members.map((m) => [m.agent.name, m.busy])).toEqual([
      ['Ada', true],
      ['Rex', false],
    ]);
    expect(suggestName([ada])).toBe('Bo');
  });
});
