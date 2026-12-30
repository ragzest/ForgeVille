import type { Tablet, TabletStatus } from '../../office/officeState.ts';
import { COLORS } from '../../ui/tokens.ts';

/**
 * What a desk tablet shows: the person, their task, its stage and what they
 * are doing, all read from the office state. With nothing to read it says so
 * plainly and never makes anything up. Pure and free of three.js.
 */

export interface TabletFace {
  readonly name: string;
  readonly role: string;
  readonly project: string;
  readonly status: { readonly text: string; readonly color: string };
  readonly activity: string;
  /** `FV-12 · Add-to-list button`, or a plain "no assignment" line. */
  readonly task: string;
  readonly hasTask: boolean;
  /** Steps along Backlog → Done; null when blocked or there is no task. */
  readonly stage: { readonly step: number; readonly of: number; readonly label: string } | null;
  readonly pullRequest: string | null;
  /** Small tag in the corner, so simulated data is never mistaken for real. */
  readonly source: string;
  readonly key: string;
}

const STATUS_COLOR: Readonly<Record<TabletStatus, string>> = {
  working: COLORS.success,
  reviewing: COLORS.review,
  awaiting_review: COLORS.amber,
  blocked: COLORS.danger,
  available: COLORS.inkSoft,
  unknown: COLORS.inkSoft,
};

export function tabletFace(tablet: Tablet | null, fallbackName = ''): TabletFace {
  const face: Omit<TabletFace, 'key'> = tablet
    ? {
        name: tablet.name,
        role: tablet.role,
        project: tablet.project,
        status: { text: tablet.statusLabel, color: STATUS_COLOR[tablet.status] },
        activity: tablet.activity,
        task: tablet.task ? `${tablet.task.key} · ${tablet.task.title}` : 'Current assignment: none',
        hasTask: tablet.task !== null,
        stage: tablet.stage ? { step: tablet.stage.step, of: tablet.stage.of, label: tablet.stage.label } : null,
        pullRequest: tablet.pullRequest ? `PR #${String(tablet.pullRequest.number)} · ${tablet.pullRequest.state}` : null,
        source: tablet.source === 'github' ? 'GITHUB' : tablet.source === 'local' ? 'LIVE' : 'SIMULATED',
      }
    : {
        name: fallbackName,
        role: '',
        project: '',
        status: { text: 'No status', color: COLORS.inkSoft },
        activity: 'Nothing reported for this desk',
        task: 'Current assignment: none',
        hasTask: false,
        stage: null,
        pullRequest: null,
        source: '',
      };
  return { ...face, key: JSON.stringify(face) };
}
