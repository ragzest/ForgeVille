import type { OfficeCard } from '../../office/officeState.ts';
import { PRIORITY_WORDS, cardStatus } from '../../world/board/officeBoard.ts';
import { PR_TAG } from '../../world/board/whiteboard.ts';

const KIND: Readonly<Record<OfficeCard['kind'], string>> = { task: 'Task', issue: 'Issue', 'pull-request': 'Pull request' };

/**
 * A GitHub card, in full and read-only: everything GitHub said about it, with
 * links out to the issue and its pull request. The board never changes
 * GitHub; move the work there and the board follows on the next sync.
 */
export function CardDetail({ card, project }: { card: OfficeCard; project: string }) {
  const pr = card.pullRequest;
  return (
    <section className="board-detail" aria-labelledby="board-detail-heading">
      <h3 id="board-detail-heading">
        {card.key} · {card.title}
      </h3>
      <dl className="desk-facts">
        <dt>Project</dt>
        <dd>{project}</dd>
        <dt>Type</dt>
        <dd>{KIND[card.kind]}</dd>
        <dt>Status</dt>
        <dd>{cardStatus(card)}</dd>
        <dt>Assigned to</dt>
        <dd>
          {card.assignees.length === 0
            ? 'Nobody yet'
            : card.assignees.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ', '}
                  {a.url ? (
                    <a href={a.url} target="_blank" rel="noopener noreferrer">
                      {a.name}
                    </a>
                  ) : (
                    a.name
                  )}
                </span>
              ))}
        </dd>
        <dt>Priority</dt>
        <dd>{card.priority ? PRIORITY_WORDS[card.priority] : 'No priority label'}</dd>
        <dt>Pull request</dt>
        <dd>
          {pr ? (
            <>
              <span className="board-pr-tag" style={{ background: PR_TAG[pr.state].color }}>
                {PR_TAG[pr.state].label}
              </span>{' '}
              #{pr.number} · {pr.title}
              {pr.author ? ` · by ${pr.author.name}` : ''}
            </>
          ) : (
            'None linked'
          )}
        </dd>
        {card.updatedAt && (
          <>
            <dt>Updated</dt>
            <dd>{new Date(card.updatedAt).toLocaleString()}</dd>
          </>
        )}
      </dl>
      <div className="desk-actions board-links">
        {card.url && card.kind !== 'pull-request' && (
          <a className="btn" href={card.url} target="_blank" rel="noopener noreferrer">
            Open {card.key} on GitHub
          </a>
        )}
        {pr?.url && (
          <a className="btn" href={pr.url} target="_blank" rel="noopener noreferrer">
            Open pull request #{pr.number}
          </a>
        )}
      </div>
      <p className="panel-note">Read-only. GitHub is the source of truth: change the work there and the board follows on the next sync.</p>
    </section>
  );
}
