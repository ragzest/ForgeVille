import { useEffect, useRef } from 'react';
import { useInteraction } from '../../store/interaction.ts';
import { liveCliRows } from '../../world/screens/cli.ts';
import { deskById } from '../../office/officeState.ts';
import { useOfficeState } from '../../office/useOfficeState.ts';

/**
 * A desk on a live project floor: the tablet for a person GitHub shows on
 * open work. Read only, from OfficeState; nothing here is simulated.
 */
export function LiveDeskPanel({ deskId, title }: { deskId: string; title: string }) {
  const close = useInteraction((s) => s.close);
  const found = deskById(useOfficeState(), deskId);
  const tablet = found?.desk.tablet;
  const log = useRef<HTMLOListElement>(null);
  const steps = found?.desk.session?.steps.length ?? 0;
  const lastAt = found?.desk.session?.steps.at(-1)?.at;
  // Open on the newest step, and follow new ones as they arrive.
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [steps, lastAt]);
  return (
    <section className="panel desk-panel" role="dialog" aria-modal="false" aria-labelledby="interaction-panel-title">
      <header className="panel-header">
        <h2 id="interaction-panel-title">{title}</h2>
        <button type="button" className="panel-close" onClick={close} aria-label="Close panel">
          ×
        </button>
      </header>
      {!found || !tablet ? (
        <p className="panel-note">Nobody GitHub shows on open work sits here any more.</p>
      ) : (
        <>
          <p>
            <strong>{tablet.name}</strong> · {tablet.role} on {tablet.project}
          </p>
          <p data-tablet-status={tablet.status}>
            {tablet.statusLabel}: {tablet.activity}
          </p>
          {tablet.task && (
            <p>
              Working on{' '}
              {tablet.task.url ? (
                <a href={tablet.task.url} target="_blank" rel="noreferrer">
                  {tablet.task.key} {tablet.task.title}
                </a>
              ) : (
                `${tablet.task.key} ${tablet.task.title}`
              )}
              {tablet.stage ? ` (${tablet.stage.label})` : ''}
            </p>
          )}
          {tablet.pullRequest && (
            <p>
              Pull request{' '}
              {tablet.pullRequest.url ? (
                <a href={tablet.pullRequest.url} target="_blank" rel="noreferrer">
                  #{tablet.pullRequest.number} {tablet.pullRequest.title}
                </a>
              ) : (
                `#${String(tablet.pullRequest.number)} ${tablet.pullRequest.title}`
              )}{' '}
              · {tablet.pullRequest.state}
            </p>
          )}
          {found.desk.session ? (
            <>
              <ol ref={log} className="live-session-log" aria-label="Latest steps of this session" data-flavor={found.desk.session.meta.cli}>
                {liveCliRows(found.desk.session.meta.cli, found.desk.session.steps).map((r, i) => (
                  <li key={String(i)} data-tone={r.tone} data-nested={r.nested || undefined}>
                    <span aria-hidden="true">{r.glyph}</span> {r.text}
                  </li>
                ))}
              </ol>
              <p className="panel-note">
                Live from your computer, read-only. Code, diffs and command output stay there; secrets are masked. {found.desk.session.meta.cwd}
              </p>
            </>
          ) : found.desk.occupant === 'hired-agent' ? (
            <p className="panel-note">An agent you hired, run by the agent runner on your computer. Pair the live sessions helper too to see its steps on this monitor.</p>
          ) : (
            <p className="panel-note">From GitHub. No agent works at this desk yet.</p>
          )}
        </>
      )}
    </section>
  );
}
