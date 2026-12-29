import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { projectsStore } from '../../office/projectsStore.ts';
import { repoSyncStore } from '../../office/repoSync.ts';
import { INITIAL_INTERACTION, interactionStore } from '../../store/interaction.ts';
import { WorkflowProvider } from '../../store/WorkflowProvider.tsx';
import { createWorkflowStore } from '../../store/workflowStore.ts';
import { InteractionPanel } from '../navigation/InteractionPanel.tsx';
import { PROJECTS_TARGET } from './projectsText.ts';

function renderPanel() {
  render(
    <WorkflowProvider store={createWorkflowStore()}>
      <InteractionPanel />
    </WorkflowProvider>,
  );
  act(() => {
    interactionStore.getState().activate(PROJECTS_TARGET);
  });
}

beforeEach(() => {
  window.localStorage.clear();
  projectsStore.setState({ projects: [] });
  repoSyncStore.setState({ repos: {}, token: null, rate: null });
  interactionStore.setState(INITIAL_INTERACTION);
});

describe('projects panel', () => {
  it('says the office is a simulated demo until a project exists', () => {
    renderPanel();
    const panel = screen.getByRole('dialog', { name: 'Projects' });
    expect(panel).toHaveAttribute('data-office-mode', 'demo');
    expect(within(panel).getByText('simulated demo')).toBeInTheDocument();
    expect(within(panel).getByRole('form', { name: 'New project' })).toBeInTheDocument();
  });

  it('creates a project on floor 1 with its repository, and refuses bad input', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Give the project a name.');

    await user.type(screen.getByLabelText('Name'), 'Customer Portal');
    await user.type(screen.getByLabelText('GitHub repository'), 'not a repo');
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Use owner/name or a github.com link.');
    expect(screen.getByLabelText('GitHub repository')).toHaveAttribute('aria-invalid', 'true');

    await user.clear(screen.getByLabelText('GitHub repository'));
    await user.type(screen.getByLabelText('GitHub repository'), 'https://github.com/acme/portal');
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    const panel = screen.getByRole('dialog', { name: 'Projects' });
    expect(panel).toHaveAttribute('data-office-mode', 'live');
    const list = screen.getByRole('list', { name: 'Your projects' });
    expect(within(list).getByText('Customer Portal')).toBeInTheDocument();
    expect(within(list).getByLabelText('Floor 1')).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'acme/portal' })).toHaveAttribute('href', 'https://github.com/acme/portal');
    expect(within(list).getByText('Reading from GitHub…')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('forgeville.projects.v1') ?? '[]')).toHaveLength(1);
  });

  it('shows real GitHub cards by column, with links', async () => {
    const user = userEvent.setup();
    projectsStore.getState().create({ name: 'Portal', repo: 'acme/portal' });
    repoSyncStore.setState({
      repos: {
        'acme/portal': {
          status: 'ok',
          data: {
            fetchedAt: new Date().toISOString(),
            issues: [
              { number: 4, title: 'Implement authentication UI', state: 'open', labels: ['priority: high'], assignees: ['carol'], author: 'a', url: 'https://github.com/acme/portal/issues/4', createdAt: '', updatedAt: '2026-12-20', closedAt: null },
            ],
            pulls: [
              { number: 9, title: 'Auth UI', state: 'open', merged: false, draft: true, labels: [], assignees: [], author: 'carol', requestedReviewers: [], closesIssues: [4], headRef: 'auth', baseRef: 'main', url: 'https://github.com/acme/portal/pull/9', createdAt: '', updatedAt: '2026-12-21', mergedAt: null },
            ],
          },
        },
      },
    });
    renderPanel();
    expect(screen.getByText(/Synced just now · 1 open issue · 1 open PR/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Board' }));
    const column = screen.getByRole('heading', { name: /In Progress/ }).closest('section');
    if (!column) throw new Error('In Progress column missing');
    const link = within(column).getByRole('link', { name: /#4 Implement authentication UI/ });
    expect(link).toHaveAttribute('href', 'https://github.com/acme/portal/issues/4');
    expect(within(column).getByText('high priority · carol · PR #9 draft')).toBeInTheDocument();
    const tablets = screen.getByRole('region', { name: 'Desk tablets' });
    expect(within(tablets).getByText('Working on draft PR #9')).toBeInTheDocument();
  });

  it('removes a project only after a second click, leaving its floor vacant', async () => {
    const user = userEvent.setup();
    projectsStore.getState().create({ name: 'A' });
    projectsStore.getState().create({ name: 'B' });
    renderPanel();
    const rowA = screen.getByText('A').closest('li') as HTMLElement;
    await user.click(within(rowA).getByRole('button', { name: 'Remove' }));
    expect(within(rowA).getByText('Floor 1 becomes vacant. Nothing on GitHub changes.')).toBeInTheDocument();
    await user.click(within(rowA).getByRole('button', { name: 'Remove A' }));
    expect(projectsStore.getState().projects.map((p) => [p.name, p.floor])).toEqual([['B', 2]]);
  });

  it('keeps a token only in this browser and can remove it', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByText(/GitHub access/));
    await user.type(screen.getByLabelText('GitHub token'), 'github_pat_x');
    await user.click(screen.getByRole('button', { name: 'Save token' }));
    expect(window.localStorage.getItem('forgeville.github-token')).toBe('github_pat_x');
    expect(screen.getByText(/token saved/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove token' }));
    expect(repoSyncStore.getState().token).toBeNull();
  });
});

describe('mission control portfolio', () => {
  it('lists each live project with its counts, and is absent in the demo', async () => {
    const { MissionControlPanel } = await import('../mission-control/MissionControlPanel.tsx');
    const { unmount } = render(
      <WorkflowProvider store={createWorkflowStore()}>
        <MissionControlPanel />
      </WorkflowProvider>,
    );
    expect(screen.queryByRole('heading', { name: /Your projects/ })).not.toBeInTheDocument();
    unmount();

    projectsStore.getState().create({ name: 'Portal', repo: 'acme/portal' });
    projectsStore.getState().create({ name: 'Docs' });
    repoSyncStore.setState({
      repos: {
        'acme/portal': {
          status: 'ok',
          data: {
            fetchedAt: new Date().toISOString(),
            issues: [{ number: 1, title: 'Stuck', state: 'open', labels: ['blocked'], assignees: [], author: null, url: '', createdAt: '', updatedAt: '', closedAt: null }],
            pulls: [],
          },
        },
      },
    });
    render(
      <WorkflowProvider store={createWorkflowStore()}>
        <MissionControlPanel />
      </WorkflowProvider>,
    );
    const table = screen.getByRole('table');
    const portal = within(table).getByRole('row', { name: /Portal/ });
    expect(portal).toHaveAttribute('data-attention', 'true');
    expect(within(portal).getByText('1 blocked')).toBeInTheDocument();
    const docs = within(table).getByRole('row', { name: /Docs/ });
    expect(within(docs).getByText('No repository connected')).toBeInTheDocument();
  });
});
