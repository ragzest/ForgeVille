import type { WorkflowSnapshot } from '../domain/index.ts';
import type { OfficeProject } from '../office/officeState.ts';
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
  const { tablet } = desk;
  const on = tablet.task ? `${tablet.task.key} ${tablet.task.title}` : tablet.activity;
  return { ...base, name: tablet.name, caption: [tablet.name, on], title: `github · ${tablet.name}@${project.name.toLowerCase()}` };
}
