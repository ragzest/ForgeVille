import { OFFICE_COLUMN_LABELS } from '../../office/officeState.ts';
import { portfolio } from '../../office/portfolio.ts';
import { useOfficeState } from '../../office/useOfficeState.ts';
import { syncText } from './projectsText.ts';

const SHOWN = ['backlog', 'ready', 'in_progress', 'in_review', 'blocked'] as const;

/**
 * The owner's view of every project, at the top of mission control. Shown
 * only once the user has projects; the simulated demo keeps its own numbers.
 */
export function PortfolioSection() {
  const view = portfolio(useOfficeState());
  if (view.mode !== 'live') return null;
  return (
    <section className="mission-section portfolio" aria-labelledby="portfolio-heading">
      <h3 id="portfolio-heading" className="pr-subheading">
        Your projects <span className="mission-section-note">· live from GitHub</span>
      </h3>
      <table className="portfolio-table">
        <thead>
          <tr>
            <th scope="col">Floor</th>
            <th scope="col">Project</th>
            {SHOWN.map((c) => (
              <th scope="col" key={c}>
                {OFFICE_COLUMN_LABELS[c]}
              </th>
            ))}
            <th scope="col">Open PRs</th>
          </tr>
        </thead>
        <tbody>
          {view.rows.map((r) => (
            <tr key={r.projectId} data-attention={r.attention ? 'true' : 'false'}>
              <td>{r.level}</td>
              <th scope="row">
                {r.repoUrl ? (
                  <a href={r.repoUrl} target="_blank" rel="noreferrer">
                    {r.name}
                  </a>
                ) : (
                  r.name
                )}
                <span className="portfolio-sync">{r.attention ?? syncText(r.sync)}</span>
                {r.sessions.total > 0 && (
                  <span className="portfolio-sync" data-sessions={r.sessions.total}>
                    {r.sessions.total === 1 ? '1 coding session' : `${String(r.sessions.total)} coding sessions`}
                    {r.sessions.working ? `, ${String(r.sessions.working)} working` : ''}
                  </span>
                )}
              </th>
              {SHOWN.map((c) => (
                <td key={c} className={c === 'blocked' && r.counts.blocked > 0 ? 'is-blocked' : undefined}>
                  {r.sync.status === 'no-repo' ? '–' : r.counts[c]}
                </td>
              ))}
              <td>{r.sync.status === 'no-repo' ? '–' : r.openPullRequests}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
