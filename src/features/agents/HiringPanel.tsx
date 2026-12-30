import { useState } from 'react';
import { LIMIT_RANGES } from '../../agents/limits.ts';
import type { AgentLimits, AgentRole, AgentTool } from '../../agents/types.ts';
import { useAgentsRunner } from '../../office/agentsRunner.ts';
import { repoSlug } from '../../office/projects.ts';
import { useProjects } from '../../office/projectsStore.ts';
import { interactionStore, useInteraction } from '../../store/interaction.ts';
import { PROJECTS_TARGET } from '../projects/projectsText.ts';
import { floorTeams, suggestName } from './hiring.ts';

const ROLE_WORDS: Readonly<Record<AgentRole, string>> = { developer: 'Developer', reviewer: 'Reviewer' };
const TOOL_WORDS: Readonly<Record<AgentTool, string>> = { claude: 'Claude Code', codex: 'Codex' };
const LIMIT_FIELDS: readonly { key: keyof AgentLimits; label: string }[] = [
  { key: 'concurrent', label: 'Agents working at once' },
  { key: 'tasksPerDay', label: 'Tasks started per day' },
  { key: 'minutesPerTask', label: 'Minutes per run' },
  { key: 'reviewRounds', label: 'Review rounds' },
  { key: 'ceoHeadcount', label: 'Agents the CEO may hire on its own' },
];

/**
 * The CEO's hiring desk (RA-06): who works on each floor and what they are
 * doing, open positions, hiring and letting go, the red Stop all switch,
 * today's usage and the limits. Everything here comes from, and goes to, the
 * agent runner on the owner's computer.
 */
export function HiringPanel() {
  const close = useInteraction((s) => s.close);
  const status = useAgentsRunner((s) => s.status);
  const snapshot = useAgentsRunner((s) => s.snapshot);
  const command = useAgentsRunner((s) => s.command);
  const projects = useProjects((s) => s.projects).filter((p) => p.repo);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<AgentRole>('developer');
  const [tool, setTool] = useState<AgentTool>('claude');
  const [repo, setRepo] = useState('');
  const [name, setName] = useState('');
  const [model, setModel] = useState('');
  const [limits, setLimits] = useState<Partial<Record<keyof AgentLimits, string>>>({});

  const send = (path: Parameters<typeof command>[0], body: Record<string, unknown>) => {
    setError(null);
    return command(path, body).then((r) => {
      if (!r.ok) setError(r.error);
      return r.ok;
    });
  };
  const slugs = projects.map((p) => (p.repo ? repoSlug(p.repo).toLowerCase() : ''));
  const teams = snapshot ? floorTeams(snapshot, slugs) : [];
  const nameOf = (slug: string) => projects.find((p) => p.repo && repoSlug(p.repo).toLowerCase() === slug)?.name ?? slug;
  const target = repo || (slugs[0] ?? '');

  return (
    <section className="panel hiring-panel" role="dialog" aria-modal="false" aria-labelledby="interaction-panel-title">
      <header className="panel-header">
        <h2 id="interaction-panel-title">Hiring desk</h2>
        <button type="button" className="panel-close" onClick={close} aria-label="Close panel">
          ×
        </button>
      </header>
      {status !== 'ok' || !snapshot ? (
        <>
          <p className="panel-note">
            Hire agents that code, test and merge real tasks with your own Claude Code and Codex. Start <code>npm run agents</code> on your computer and connect
            it under Projects first.
          </p>
          <button type="button" className="btn" onClick={() => { interactionStore.getState().activate(PROJECTS_TARGET); }}>
            Open Projects
          </button>
        </>
      ) : (
        <>
          <div className={snapshot.stopAll ? 'hiring-stop is-stopped' : 'hiring-stop'}>
            <p>
              {snapshot.stopAll ? (
                <strong>All agents are stopped. Nothing new starts.</strong>
              ) : (
                <>
                  <strong>{snapshot.usage.running}</strong> of {snapshot.limits.concurrent} working · <strong>{snapshot.usage.startedToday}</strong> of{' '}
                  {snapshot.limits.tasksPerDay} tasks started today
                  {snapshot.usage.costUsdToday > 0 && <> · Claude Code estimate ${snapshot.usage.costUsdToday.toFixed(2)} today</>}
                </>
              )}
            </p>
            <button type="button" className={snapshot.stopAll ? 'btn' : 'btn btn-danger'} onClick={() => void send('/v1/stop-all', { on: !snapshot.stopAll })}>
              {snapshot.stopAll ? 'Let agents work again' : 'Stop all agents'}
            </button>
          </div>

          {teams.length === 0 && <p className="panel-note">Create a project with a GitHub repo under Projects; each one is a floor you can hire for.</p>}
          {teams.map((team) => (
            <section key={team.repo} className="hiring-floor" aria-label={`Team on ${nameOf(team.repo)}`}>
              <h3 className="pr-subheading">
                {nameOf(team.repo)} <span className="mission-section-note">· {team.repo}</span>
              </h3>
              {!team.allowed && <p className="panel-note">Agents may not work here yet; switch it on under Projects.</p>}
              {team.members.length > 0 && (
                <ul className="hiring-team">
                  {team.members.map((m) => (
                    <li key={m.agent.id} data-busy={m.busy}>
                      <span className="hiring-name">{m.agent.name}</span>
                      <span className="panel-note">
                        {ROLE_WORDS[m.agent.role]} · {TOOL_WORDS[m.agent.tool]}
                        {m.agent.model ? ` (${m.agent.model})` : ''}
                        {m.agent.hiredBy === 'ceo' ? ' · hired by the CEO' : ''}
                      </span>
                      <span className="hiring-doing">{m.doing}</span>
                      <button type="button" className="btn btn-quiet" onClick={() => void send('/v1/fire', { agent: m.agent.id })}>
                        Let go
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {(team.openPositions.length > 0 || team.waiting > 0) && (
                <p className="hiring-positions">
                  {team.openPositions.map((r) => (
                    <span key={r} className="hiring-open">
                      Open position: {ROLE_WORDS[r]}
                    </span>
                  ))}
                  {team.waiting > 0 && <span className="panel-note">{team.waiting === 1 ? '1 task waiting' : `${String(team.waiting)} tasks waiting`}</span>}
                </p>
              )}
            </section>
          ))}

          {slugs.length > 0 && (
            <form
              className="hiring-form"
              aria-label="Hire an agent"
              onSubmit={(e) => {
                e.preventDefault();
                const chosen = name.trim() || suggestName(snapshot.agents);
                void send('/v1/hire', { name: chosen, role, tool, repo: target, ...(model.trim() ? { model: model.trim() } : {}) }).then((ok) => {
                  if (ok) {
                    setName('');
                    setModel('');
                  }
                });
              }}
            >
              <h3 className="pr-subheading">Hire an agent</h3>
              <label>
                Floor
                <select value={target} onChange={(e) => { setRepo(e.target.value); }}>
                  {slugs.map((s) => (
                    <option key={s} value={s}>
                      {nameOf(s)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Role
                <select value={role} onChange={(e) => { setRole(e.target.value as AgentRole); }}>
                  <option value="developer">Developer</option>
                  <option value="reviewer">Reviewer</option>
                </select>
              </label>
              <label>
                Works in
                <select value={tool} onChange={(e) => { setTool(e.target.value as AgentTool); }}>
                  <option value="claude">Claude Code</option>
                  <option value="codex">Codex</option>
                </select>
              </label>
              <label>
                Name
                <input value={name} maxLength={40} placeholder={suggestName(snapshot.agents)} onChange={(e) => { setName(e.target.value); }} />
              </label>
              <label>
                Model (optional)
                <input value={model} maxLength={80} placeholder="CLI default" onChange={(e) => { setModel(e.target.value); }} />
              </label>
              <button type="submit" className="btn">
                Hire
              </button>
              <p className="panel-note">Each hire works with your own {TOOL_WORDS[tool]} account, so its work counts toward your usage.</p>
            </form>
          )}

          <details className="hiring-limits">
            <summary>Limits</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const body: Record<string, number> = {};
                for (const f of LIMIT_FIELDS) {
                  const v = limits[f.key];
                  if (v !== undefined && v !== '') body[f.key] = Number(v);
                }
                void send('/v1/limits', body).then(() => { setLimits({}); });
              }}
            >
              {LIMIT_FIELDS.map((f) => {
                const [lo, hi] = LIMIT_RANGES[f.key];
                return (
                  <label key={f.key}>
                    {f.label}
                    <input
                      type="number"
                      min={lo}
                      max={hi}
                      value={limits[f.key] ?? String(snapshot.limits[f.key])}
                      onChange={(e) => { setLimits({ ...limits, [f.key]: e.target.value }); }}
                    />
                  </label>
                );
              })}
              <p className="panel-note">
                {snapshot.limits.ceoHeadcount > 0
                  ? `The CEO hires up to ${String(snapshot.limits.ceoHeadcount)} agents itself when a task has waited 10 minutes: a reviewer when a floor has none, or a developer when tasks outnumber free developers. It never lets anyone go.`
                  : 'The CEO hires nobody on its own until you raise this above 0.'}
              </p>
              <button type="submit" className="btn btn-quiet">
                Save limits
              </button>
            </form>
          </details>
        </>
      )}
      {error && (
        <p className="panel-note is-error" role="alert">
          {error}
        </p>
      )}
      <p className="panel-note">
        Press <kbd>Esc</kbd> to close.
      </p>
    </section>
  );
}
