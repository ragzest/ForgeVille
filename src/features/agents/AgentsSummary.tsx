import { useAgentsRunner } from '../../office/agentsRunner.ts';
import { openHiringDesk } from './hiring.ts';

/** One line in mission control: the hired team at a glance, and the way to the hiring desk. */
export function AgentsSummary() {
  const status = useAgentsRunner((s) => s.status);
  const snapshot = useAgentsRunner((s) => s.snapshot);
  if (status !== 'ok' || !snapshot) return null;
  const merged = snapshot.tasks.filter((t) => t.stage === 'merged').length;
  const needsYou = snapshot.tasks.filter((t) => t.stage === 'needs_you').length;
  return (
    <p className="mission-agents" data-testid="mission-agents">
      <span>
        <strong>{snapshot.agents.length}</strong> agents hired · <strong>{snapshot.usage.running}</strong> working · <strong>{merged}</strong> merged
        {needsYou > 0 && (
          <>
            {' '}
            · <strong className="is-danger">{needsYou}</strong> need you
          </>
        )}
        {snapshot.stopAll && <> · all stopped</>}
      </span>
      <button type="button" className="btn btn-quiet" onClick={openHiringDesk}>
        Hiring desk
      </button>
    </p>
  );
}
