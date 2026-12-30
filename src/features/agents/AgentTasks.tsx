import { useState } from 'react';
import { STAGE_WORDS } from '../../agents/feed.ts';
import { hasReviewer } from '../../agents/pick.ts';
import type { AgentTask } from '../../agents/types.ts';
import { useAgentsRunner } from '../../office/agentsRunner.ts';
import { repoSyncStore } from '../../office/repoSync.ts';
import type { OfficeProject } from '../../office/officeState.ts';

const RUNNING: readonly AgentTask['stage'][] = ['setup', 'coding', 'testing', 'pushing', 'reviewing', 'checks', 'merging'];

/**
 * On a live project's board: create a task for hired agents, and follow the
 * ones in flight. The runner opens each task as a GitHub issue, so it also
 * shows up as a card once GitHub syncs.
 */
export function AgentTasks({ project }: { project: OfficeProject }) {
  const status = useAgentsRunner((s) => s.status);
  const snapshot = useAgentsRunner((s) => s.snapshot);
  const command = useAgentsRunner((s) => s.command);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!project.repo) return null;
  const repo = project.repo.slug.toLowerCase();
  const allowed = snapshot?.projects.some((p) => p.repo === repo && p.allowed) ?? false;
  const team = snapshot?.agents.filter((a) => a.repo === repo) ?? [];
  const tasks = [...(snapshot?.tasks ?? [])].filter((t) => t.repo === repo).reverse().slice(0, 8);
  const name = (id: string | null) => team.find((a) => a.id === id)?.name ?? null;

  const hint =
    status !== 'ok'
      ? 'Connect the agent runner under Projects to give tasks to hired agents.'
      : !allowed
        ? 'Switch on “Agents may work on this project” under Projects first.'
        : !team.some((a) => a.role === 'developer')
          ? 'No developer is hired on this floor yet; tasks wait until one is.'
          : !hasReviewer(team, repo)
            ? 'No reviewer is hired on this floor yet; tasks wait until one is.'
            : null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const r = await command('/v1/tasks', { repo, title, body });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setTitle('');
    setBody('');
    setOpen(false);
    // The issue appears on GitHub in a moment; ask for it soon instead of at the next poll.
    window.setTimeout(() => void repoSyncStore.getState().refresh(project.repo ?? undefined), 4_000);
  };

  return (
    <section className="agent-tasks" aria-label="Tasks for hired agents">
      <div className="agent-tasks-head">
        <h3>Tasks for agents</h3>
        {!open && (
          <button type="button" className="btn" disabled={status !== 'ok' || !allowed} onClick={() => { setOpen(true); }}>
            New task
          </button>
        )}
      </div>
      {hint && <p className="panel-note">{hint}</p>}
      {open && (
        <form
          className="agent-task-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label htmlFor="agent-task-title">What should be done?</label>
          <input id="agent-task-title" value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); }} placeholder="Add a dark mode toggle to settings" required />
          <label htmlFor="agent-task-body">Details for the agent (optional)</label>
          <textarea id="agent-task-body" value={body} rows={4} maxLength={8000} onChange={(e) => { setBody(e.target.value); }} placeholder="Where it goes, how it should behave, what to test." />
          <p className="panel-note">It opens as a GitHub issue on {project.repo.slug}. A hired developer picks it up, then a second agent reviews it before it merges.</p>
          <div className="project-actions">
            <button type="submit" className="btn" disabled={busy || !title.trim()}>
              {busy ? 'Creating…' : 'Create task'}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => { setOpen(false); }}>
              Cancel
            </button>
          </div>
          {error && (
            <p className="panel-note is-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
      {tasks.length > 0 && (
        <ul className="agent-task-list">
          {tasks.map((t) => (
            <li key={t.id} data-stage={t.stage}>
              <span className="agent-task-title">
                {t.issue ? `#${String(t.issue)} ` : ''}
                {t.title}
              </span>
              <span className="panel-note">
                {STAGE_WORDS[t.stage]}
                {name(t.assignee) ? ` · ${name(t.assignee) ?? ''}` : ''}
                {t.reason ? ` · ${t.reason}` : ''}
              </span>
              {RUNNING.includes(t.stage) && (
                <button type="button" className="btn btn-quiet" onClick={() => void command('/v1/stop', { task: t.id })}>
                  Stop
                </button>
              )}
              {(t.stage === 'needs_you' || t.stage === 'stopped') && (
                <button type="button" className="btn btn-quiet" onClick={() => void command('/v1/requeue', { task: t.id })}>
                  Try again
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
