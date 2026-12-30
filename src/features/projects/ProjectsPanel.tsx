import { useState, type SyntheticEvent } from 'react';
import { AgentsRunner } from '../agents/AgentsRunner.tsx';
import { LocalSessions } from './LocalSessions.tsx';
import { syncText } from './projectsText.ts';
import { useInteraction } from '../../store/interaction.ts';
import {
  OFFICE_COLUMNS,
  OFFICE_COLUMN_LABELS,
  cardsInColumn,
  type OfficeProject,
} from '../../office/officeState.ts';
import { repoSlug, type UserProject } from '../../office/projects.ts';
import { useProjects, type ProjectCommand } from '../../office/projectsStore.ts';
import { useRepoSync, repoSyncStore } from '../../office/repoSync.ts';
import { useOfficeState } from '../../office/useOfficeState.ts';

function openCounts(project: OfficeProject): string {
  const open = project.cards.filter((c) => c.column !== 'done');
  const issues = open.filter((c) => c.kind === 'issue').length;
  const prs = project.cards.filter((c) => c.pullRequest && (c.pullRequest.state === 'open' || c.pullRequest.state === 'draft')).length;
  const plural = (n: number, one: string) => `${String(n)} ${one}${n === 1 ? '' : 's'}`;
  return `${plural(issues, 'open issue')} · ${plural(prs, 'open PR')}`;
}

interface FormProps {
  readonly initial?: UserProject;
  readonly submitLabel: string;
  readonly onSubmit: (draft: { name: string; description: string; repo: string }) => ProjectCommand;
  readonly onDone: () => void;
  readonly onCancel?: () => void;
}

function ProjectForm({ initial, submitLabel, onSubmit, onDone, onCancel }: FormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [repo, setRepo] = useState(initial?.repo ? repoSlug(initial.repo) : '');
  const [error, setError] = useState<{ field: string; reason: string } | null>(null);
  const idBase = initial ? `edit-${initial.id}` : 'new-project';

  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    const result = onSubmit({ name, description, repo });
    if (result.ok) {
      setError(null);
      if (!initial) {
        setName('');
        setDescription('');
        setRepo('');
      }
      onDone();
    } else {
      setError({ field: result.field, reason: result.reason });
    }
  };
  const errorId = `${idBase}-error`;
  const invalid = (field: string) => (error?.field === field ? { 'aria-invalid': true, 'aria-describedby': errorId } : {});

  return (
    <form className="project-form" onSubmit={submit} aria-label={initial ? `Edit ${initial.name}` : 'New project'}>
      <label htmlFor={`${idBase}-name`}>Name</label>
      <input id={`${idBase}-name`} value={name} onChange={(e) => { setName(e.target.value); }} placeholder="Customer Portal" autoComplete="off" {...invalid('name')} />
      <label htmlFor={`${idBase}-repo`}>GitHub repository</label>
      <input
        id={`${idBase}-repo`}
        value={repo}
        onChange={(e) => { setRepo(e.target.value); }}
        placeholder="owner/name or github.com link (optional)"
        autoComplete="off"
        spellCheck={false}
        {...invalid('repo')}
      />
      <label htmlFor={`${idBase}-description`}>Description</label>
      <input id={`${idBase}-description`} value={description} onChange={(e) => { setDescription(e.target.value); }} placeholder="Optional" autoComplete="off" {...invalid('description')} />
      {error && (
        <p id={errorId} className="project-error" role="alert">
          {error.reason}
        </p>
      )}
      <div className="project-actions">
        <button type="submit" className="btn">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function ProjectBoard({ project }: { project: OfficeProject }) {
  if (project.sync.status === 'no-repo') return <p className="panel-note">Connect a repository to see its issues and pull requests here.</p>;
  if (!project.cards.length) {
    return <p className="panel-note">{project.sync.status === 'ok' ? 'No issues or pull requests yet.' : 'Nothing to show yet.'}</p>;
  }
  return (
    <div className="project-board" aria-label={`${project.name} board`}>
      {project.desks.length > 0 && (
        <section className="project-column" aria-label="Desk tablets">
          <h4>
            At their desks <span className="two-d-muted">{project.desks.length}</span>
          </h4>
          <ul>
            {project.desks.map((desk) => (
              <li key={desk.id} className="project-card project-tablet" data-status={desk.tablet.status}>
                <span>
                  <strong>{desk.tablet.name}</strong> · {desk.tablet.statusLabel}
                </span>
                <span className="project-card-meta">{desk.tablet.activity}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {OFFICE_COLUMNS.map((column) => {
        const cards = cardsInColumn(project, column);
        if (!cards.length) return null;
        return (
          <section key={column} className="project-column" data-column={column}>
            <h4>
              {OFFICE_COLUMN_LABELS[column]} <span className="two-d-muted">{cards.length}</span>
            </h4>
            <ul>
              {cards.map((card) => (
                <li key={card.id} className="project-card">
                  {card.url ? (
                    <a href={card.url} target="_blank" rel="noreferrer">
                      <span className="project-card-key">{card.key}</span> {card.title}
                    </a>
                  ) : (
                    <span>
                      <span className="project-card-key">{card.key}</span> {card.title}
                    </span>
                  )}
                  <span className="project-card-meta">
                    {[
                      card.detail,
                      card.priority ? `${card.priority} priority` : null,
                      card.assignees.map((a) => a.name).join(', ') || null,
                      card.pullRequest && card.kind !== 'pull-request' ? `PR #${String(card.pullRequest.number)} ${card.pullRequest.state}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {project.hiddenDone > 0 && <p className="panel-note">{project.hiddenDone} older done items not shown.</p>}
    </div>
  );
}

function ProjectRow({ project, record }: { project: OfficeProject; record: UserProject }) {
  const update = useProjects((s) => s.update);
  const remove = useProjects((s) => s.remove);
  const [mode, setMode] = useState<'view' | 'edit' | 'board' | 'confirm'>('view');

  return (
    <li className="project-row" data-project={project.id} data-sync={project.sync.status}>
      <div className="project-row-head">
        <span className="elevator-level" aria-label={`Floor ${String(project.level)}`}>
          {project.level}
        </span>
        <span className="project-row-copy">
          <strong>{project.name}</strong>
          {project.repo ? (
            <a href={project.repo.url} target="_blank" rel="noreferrer" className="project-repo">
              {project.repo.slug}
            </a>
          ) : null}
          <span className={project.sync.status === 'error' ? 'project-sync is-error' : 'project-sync'}>
            {syncText(project.sync)}
            {project.sync.status === 'ok' || (project.sync.status === 'error' && project.cards.length) ? ` · ${openCounts(project)}` : ''}
          </span>
        </span>
      </div>
      {mode === 'edit' ? (
        <ProjectForm
          initial={record}
          submitLabel="Save"
          onSubmit={(draft) => update(record.id, draft)}
          onDone={() => { setMode('view'); }}
          onCancel={() => { setMode('view'); }}
        />
      ) : (
        <div className="project-actions">
          <button type="button" className="btn btn-quiet" aria-expanded={mode === 'board'} onClick={() => { setMode(mode === 'board' ? 'view' : 'board'); }}>
            {mode === 'board' ? 'Hide board' : 'Board'}
          </button>
          {record.repo && (
            <button type="button" className="btn btn-quiet" onClick={() => { void repoSyncStore.getState().refresh(record.repo ?? undefined); }}>
              Refresh
            </button>
          )}
          <button type="button" className="btn btn-quiet" onClick={() => { setMode('edit'); }}>
            Edit
          </button>
          {mode === 'confirm' ? (
            <>
              <button type="button" className="btn btn-danger" onClick={() => { remove(record.id); }}>
                Remove {project.name}
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => { setMode('view'); }}>
                Keep
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-quiet" onClick={() => { setMode('confirm'); }}>
              Remove
            </button>
          )}
        </div>
      )}
      {mode === 'confirm' && <p className="panel-note">Floor {project.level} becomes vacant. Nothing on GitHub changes.</p>}
      {mode === 'board' && <ProjectBoard project={project} />}
    </li>
  );
}

function TokenSettings() {
  const token = useRepoSync((s) => s.token);
  const rate = useRepoSync((s) => s.rate);
  const setToken = useRepoSync((s) => s.setToken);
  const [draft, setDraft] = useState('');

  return (
    <details className="project-token">
      <summary>GitHub access {token ? '· token saved' : '· public repositories only'}</summary>
      <p className="panel-note">
        Public repositories need nothing. For a private repository, or more frequent updates, paste a fine-grained token with read-only access to issues and pull requests.
        It stays in this browser only and is sent only to GitHub.
      </p>
      {token ? (
        <button type="button" className="btn btn-quiet" onClick={() => { setToken(null); }}>
          Remove token
        </button>
      ) : (
        <form
          className="project-actions"
          onSubmit={(e) => {
            e.preventDefault();
            setToken(draft);
            setDraft('');
          }}
        >
          <label htmlFor="github-token" className="visually-hidden">
            GitHub token
          </label>
          <input id="github-token" type="password" value={draft} onChange={(e) => { setDraft(e.target.value); }} placeholder="github_pat_…" autoComplete="off" spellCheck={false} />
          <button type="submit" className="btn" disabled={!draft.trim()}>
            Save token
          </button>
        </form>
      )}
      {rate?.remaining != null && <p className="panel-note">GitHub requests left this hour: {rate.remaining}</p>}
    </details>
  );
}

/** Create projects, connect their GitHub repositories, and see what each one holds. */
export function ProjectsPanel() {
  const close = useInteraction((s) => s.close);
  const office = useOfficeState();
  const records = useProjects((s) => s.projects);
  const create = useProjects((s) => s.create);
  const [adding, setAdding] = useState(records.length === 0);

  return (
    <section className="panel projects-panel" role="dialog" aria-modal="false" aria-labelledby="interaction-panel-title" data-office-mode={office.mode}>
      <header className="panel-header">
        <h2 id="interaction-panel-title">Projects</h2>
        <button type="button" className="panel-close" onClick={close} aria-label="Close panel">
          ×
        </button>
      </header>
      {office.mode === 'demo' ? (
        <p className="panel-note">
          The office is showing a <strong>simulated demo</strong>. Create a project and connect its GitHub repository to show your real issues and pull
          requests. Each project gets its own floor; the ground floor is mission control.
        </p>
      ) : (
        <p className="panel-note">
          Each project has its own floor, read live from GitHub. Nothing here is simulated. The office never writes to GitHub itself; only agents you hire do, through the agent runner on your computer.
        </p>
      )}
      {office.mode === 'live' && (
        <ol className="project-list" aria-label="Your projects">
          {office.projects.map((project) => {
            const record = records.find((r) => r.id === project.id);
            return record ? <ProjectRow key={project.id} project={project} record={record} /> : null;
          })}
        </ol>
      )}
      {adding ? (
        <ProjectForm
          submitLabel="Create project"
          onSubmit={create}
          onDone={() => { setAdding(false); }}
          {...(records.length ? { onCancel: () => { setAdding(false); } } : {})}
        />
      ) : (
        <button type="button" className="btn" onClick={() => { setAdding(true); }}>
          New project
        </button>
      )}
      <TokenSettings />
      <LocalSessions />
      <AgentsRunner />
      <p className="panel-note">
        Press <kbd>Esc</kbd> to close.
      </p>
    </section>
  );
}
