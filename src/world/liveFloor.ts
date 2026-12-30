import type { WorkflowSnapshot } from '../domain/index.ts';
import type { OfficeDesk, OfficeProject } from '../office/officeState.ts';
import { CLI_NAME, folderName } from '../live/feed.ts';
import { runtimeStyle } from '../ui/runtimes.ts';
import { cliFooter, cliHeader, cliSpinner, liveCliRows } from './screens/cli.ts';
import { screenModel, type ScreenModel } from './screens/screenModel.ts';

/**
 * A live project's floor: one desk per person GitHub shows on open work
 * (`OfficeProject.desks`). Desk ids stay `desk:gh:<login>`, so the seat's
 * agent id is `gh:<login>`.
 */
export function liveTeam(project: OfficeProject): { id: string; name: string }[] {
  return project.desks.map((d) => ({ id: d.id.replace(/^desk:/, ''), name: d.tablet.name }));
}

/** The monitor at a live desk: a screensaver naming the person and what GitHub shows them on. No CLI session is invented. */
export function liveScreen(empty: WorkflowSnapshot, project: OfficeProject, seatId: string): ScreenModel {
  const desk = project.desks.find((d) => d.id === `desk:${seatId}`);
  const base = screenModel(empty, seatId);
  if (!desk) return base;
  if (desk.session) return sessionScreen(base, desk.session, desk.tablet.name);
  const { tablet } = desk;
  const on = tablet.task ? `${tablet.task.key} ${tablet.task.title}` : tablet.activity;
  const source = desk.occupant === 'hired-agent' ? 'agent' : 'github';
  return { ...base, name: tablet.name, caption: [tablet.name, on], title: `${source} · ${tablet.name}@${project.name.toLowerCase()}` };
}

const SPINNER_VERB = { read: 'Reading', edit: 'Editing', search: 'Searching', command: 'Running', tool: 'Working', plan: 'Planning' } as const;

/** A real session's monitor (LS-03): its own header, and one row per step the helper sent. */
export function sessionScreen(base: ScreenModel, session: NonNullable<OfficeDesk['session']>, name: string): ScreenModel {
  const { meta, steps, state } = session;
  const flavor = meta.cli;
  const rows = liveCliRows(flavor, steps);
  const last = steps.at(-1);
  const working = state === 'working';
  const verb = last && last.kind in SPINNER_VERB ? SPINNER_VERB[last.kind as keyof typeof SPINNER_VERB] : 'Thinking';
  const status = working ? verb : '';
  const banner = state === 'waiting' ? ({ tone: 'amber', text: 'WAITING FOR YOU' } as const) : null;
  const title = `${CLI_NAME[flavor].toLowerCase()} · ${folderName(meta.cwd)}${meta.branch ? ` · ${meta.branch}` : ''}`;
  return {
    ...base,
    mode: 'terminal',
    name,
    title,
    runtime: runtimeStyle(CLI_NAME[flavor]),
    presence: working ? 'working' : 'idle',
    lines: [],
    banner,
    live: working,
    flavor,
    header: cliHeader(flavor, meta.model ?? '', meta.cwd, meta.branch),
    rows,
    status,
    spinner: status ? cliSpinner(flavor, status) : '',
    footer: cliFooter(flavor),
    real: true,
    key: ['live', meta.id, state, String(steps.length), last?.at ?? '-', title].join('|'),
  };
}
