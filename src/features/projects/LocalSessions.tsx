import { useState } from 'react';
import { CLI_NAME, folderName, liveSessionState, sameRepo, type LiveSessionState } from '../../live/feed.ts';
import { useLiveSessions, type BridgeStatus } from '../../office/liveSessions.ts';
import { repoSlug } from '../../office/projects.ts';
import { useProjects } from '../../office/projectsStore.ts';

const STATUS_TEXT: Readonly<Record<BridgeStatus, string>> = {
  off: 'not connected',
  connecting: 'connecting…',
  ok: 'connected',
  offline: 'helper not running',
  unauthorized: 'pairing code not accepted',
  error: 'helper sent something unexpected',
};

const STATE_TEXT: Readonly<Record<LiveSessionState, string>> = { working: 'working', waiting: 'your turn', quiet: 'quiet' };

/**
 * Pair with the local helper (`npm run bridge`) and see where each real
 * Claude Code or Codex session sits. A session joins the floor of the project
 * whose repo it works in.
 */
export function LocalSessions() {
  const pairing = useLiveSessions((s) => s.pairing);
  const status = useLiveSessions((s) => s.status);
  const feed = useLiveSessions((s) => s.feed);
  const pair = useLiveSessions((s) => s.pair);
  const unpair = useLiveSessions((s) => s.unpair);
  const projects = useProjects((s) => s.projects);
  const create = useProjects((s) => s.create);
  const [code, setCode] = useState('');
  const [port, setPort] = useState('4317');
  const sessions = feed?.sessions ?? [];
  const summary = pairing ? `${STATUS_TEXT[status]}${status === 'ok' ? ` · ${String(sessions.length)} active` : ''}` : STATUS_TEXT.off;

  return (
    <details className="project-token local-sessions" open={pairing !== null && status !== 'ok' ? true : undefined}>
      <summary>Your coding sessions · {summary}</summary>
      <p className="panel-note">
        Show your real Claude Code and Codex sessions at desks. On the computer where you use them, run <code>npm run bridge</code> in your ForgeVille clone
        and paste the pairing code it prints. Code, diffs and command output stay on your computer; secrets are masked. Nothing here can type into a session.
      </p>
      {pairing ? (
        <>
          {status === 'offline' && <p className="panel-note">Start the helper with <code>npm run bridge</code>; the office picks it up within seconds.</p>}
          {status === 'ok' && sessions.length === 0 && <p className="panel-note">No session has written anything in the last few hours.</p>}
          {sessions.length > 0 && feed && (
            <ul className="local-session-list" aria-label="Your coding sessions">
              {sessions.map((s) => {
                const project = projects.find((p) => p.repo && sameRepo(repoSlug(p.repo), s.meta.repo));
                const state = liveSessionState(s, feed.generatedAt);
                return (
                  <li key={s.meta.id} data-session-state={state}>
                    <strong>{CLI_NAME[s.meta.cli]}</strong> · {folderName(s.meta.cwd)}
                    {s.meta.branch ? ` · ${s.meta.branch}` : ''} · {STATE_TEXT[state]}
                    <br />
                    {project ? (
                      <span className="panel-note">At a desk on floor {project.floor} · {project.name}</span>
                    ) : s.meta.repo ? (
                      <>
                        <span className="panel-note">{s.meta.repo} has no project yet. </span>
                        <button
                          type="button"
                          className="btn btn-quiet"
                          onClick={() => {
                            const repo = s.meta.repo ?? '';
                            create({ name: repo.split('/')[1] ?? repo, description: '', repo });
                          }}
                        >
                          Create project
                        </button>
                      </>
                    ) : (
                      <span className="panel-note">Not in a GitHub repository, so it has no floor.</span>
                    )}
                  </li>
                );
              })}
            </ul>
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
            pair(code, Number(port) || 4317);
            setCode('');
          }}
        >
          <label htmlFor="bridge-code" className="visually-hidden">
            Pairing code
          </label>
          <input id="bridge-code" type="password" value={code} onChange={(e) => { setCode(e.target.value); }} placeholder="Pairing code" autoComplete="off" spellCheck={false} />
          <label htmlFor="bridge-port" className="visually-hidden">
            Port
          </label>
          <input id="bridge-port" className="bridge-port" inputMode="numeric" value={port} onChange={(e) => { setPort(e.target.value.replace(/\D/g, '')); }} aria-describedby="bridge-port-note" />
          <button type="submit" className="btn" disabled={!code.trim()}>
            Connect
          </button>
          <span id="bridge-port-note" className="visually-hidden">
            Port the helper listens on, 4317 unless you changed it
          </span>
        </form>
      )}
    </details>
  );
}
