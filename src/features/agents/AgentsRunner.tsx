import { useState } from 'react';
import { useAgentsRunner } from '../../office/agentsRunner.ts';
import type { BridgeStatus } from '../../office/liveSessions.ts';
import { repoSlug } from '../../office/projects.ts';
import { useProjects } from '../../office/projectsStore.ts';

const STATUS_TEXT: Readonly<Record<BridgeStatus, string>> = {
  off: 'not connected',
  connecting: 'connecting…',
  ok: 'connected',
  offline: 'runner not running',
  unauthorized: 'pairing code not accepted',
  error: 'runner sent something unexpected',
};

/**
 * Pair with the agent runner (`npm run agents`) and choose which projects
 * hired agents may work on. Off for every project until switched on here.
 */
export function AgentsRunner() {
  const pairing = useAgentsRunner((s) => s.pairing);
  const status = useAgentsRunner((s) => s.status);
  const snapshot = useAgentsRunner((s) => s.snapshot);
  const pair = useAgentsRunner((s) => s.pair);
  const unpair = useAgentsRunner((s) => s.unpair);
  const command = useAgentsRunner((s) => s.command);
  const projects = useProjects((s) => s.projects).filter((p) => p.repo);
  const [code, setCode] = useState('');
  const [port, setPort] = useState('4318');
  const [error, setError] = useState<string | null>(null);
  const summary = pairing ? `${STATUS_TEXT[status]}${snapshot ? ` · ${String(snapshot.agents.length)} hired · ${String(snapshot.usage.running)} working` : ''}` : STATUS_TEXT.off;

  return (
    <details className="project-token agents-runner" open={pairing !== null && status !== 'ok' ? true : undefined}>
      <summary>Agents you hire · {summary}</summary>
      <p className="panel-note">
        Hired agents code, test and merge real tasks with your own Claude Code and Codex. On the computer where those and the GitHub CLI are signed in, run{' '}
        <code>npm run agents</code> in your ForgeVille clone and paste the pairing code it prints. Each agent works in its own copy of the repo and never gets
        your GitHub token.
      </p>
      {pairing ? (
        <>
          {status === 'offline' && <p className="panel-note">Start the runner with <code>npm run agents</code>; the office picks it up within seconds.</p>}
          {snapshot && projects.length > 0 && (
            <ul className="agents-projects" aria-label="Projects agents may work on">
              {projects.map((p) => {
                const slug = p.repo ? repoSlug(p.repo).toLowerCase() : '';
                const allowed = snapshot.projects.some((x) => x.repo === slug && x.allowed);
                const id = `agents-allow-${p.id}`;
                return (
                  <li key={p.id}>
                    <input
                      id={id}
                      type="checkbox"
                      checked={allowed}
                      onChange={(e) => {
                        setError(null);
                        void command('/v1/projects', { repo: slug, allowed: e.target.checked }).then((r) => {
                          if (!r.ok) setError(r.error);
                        });
                      }}
                    />
                    <label htmlFor={id}>
                      Agents may work on <strong>{p.name}</strong> <span className="panel-note">({slug})</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {error && (
            <p className="panel-note is-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="btn btn-quiet" onClick={unpair}>
            Disconnect
          </button>
        </>
      ) : (
        <form
          className="project-actions"
          onSubmit={(e) => {
            e.preventDefault();
            pair(code, Number(port) || 4318);
            setCode('');
          }}
        >
          <label htmlFor="agents-code" className="visually-hidden">
            Agent runner pairing code
          </label>
          <input id="agents-code" type="password" value={code} onChange={(e) => { setCode(e.target.value); }} placeholder="Pairing code" autoComplete="off" spellCheck={false} />
          <label htmlFor="agents-port" className="visually-hidden">
            Agent runner port
          </label>
          <input id="agents-port" className="bridge-port" inputMode="numeric" value={port} onChange={(e) => { setPort(e.target.value.replace(/\D/g, '')); }} />
          <button type="submit" className="btn" disabled={!code.trim()}>
            Connect
          </button>
        </form>
      )}
    </details>
  );
}
