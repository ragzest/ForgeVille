import { COLUMN_LABELS, type Task, type TaskColumn, type WorkflowSnapshot } from '../../domain/index.ts';
import { roomMeeting, type Meeting } from '../characters/meetings.ts';

/**
 * What the meeting room's wall display and whiteboard show, from one floor's
 * snapshot. Pure data, so it is tested without a canvas. Everything comes
 * from the workflow state: the agenda from the meeting a real event called
 * (or "Free" with none), sprint progress from the task columns, and the
 * whiteboard's diagram from the tasks' real dependencies.
 */

export interface Agenda {
  readonly title: string;
  readonly taskLine: string;
  readonly attendees: readonly string[];
  readonly note: string;
  /** Minutes since the event that called the meeting, on the scenario clock. */
  readonly minutes: number;
}

export interface ProgressBar {
  readonly column: TaskColumn;
  readonly label: string;
  readonly count: number;
}

export interface DiagramNode {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly assignee: string;
  readonly column: TaskColumn;
  readonly status: string;
  /** Column in the drawing: tasks with no open prerequisites on the left. */
  readonly layer: number;
  readonly row: number;
  /** The task the current meeting is about, or one it is waiting on. */
  readonly focus: boolean;
}

export interface DiagramEdge {
  /** Prerequisite → dependent. */
  readonly from: string;
  readonly to: string;
}

export interface MeetingRoomModel {
  readonly project: string;
  readonly agenda: Agenda | null;
  readonly progress: readonly ProgressBar[];
  readonly total: number;
  readonly done: number;
  readonly diagram: { readonly nodes: readonly DiagramNode[]; readonly edges: readonly DiagramEdge[] };
}

/** Columns in board order, as the progress bar reads left to right. */
export const PROGRESS_ORDER: readonly TaskColumn[] = ['merged', 'qa', 'in_review', 'in_progress', 'blocked', 'ready', 'backlog'];

/** Most boxes the whiteboard can hold legibly. */
export const DIAGRAM_MAX = 8;

const nameOf = (snapshot: WorkflowSnapshot, id: string | null) => (id ? (snapshot.agents.find((a) => a.id === id)?.name ?? id) : 'Unassigned');

function agendaOf(snapshot: WorkflowSnapshot, meeting: Meeting): Agenda {
  return {
    title: meeting.title,
    taskLine: `${meeting.task.issueKey} · ${meeting.task.title}`,
    attendees: meeting.attendees.map((id) => nameOf(snapshot, id)),
    note: meeting.note,
    minutes: Math.max(0, Math.round((Date.parse(snapshot.clock.now) - Date.parse(meeting.startedAt)) / 60_000)),
  };
}

/**
 * The dependency picture of the open work: every unfinished task that waits on
 * another or is waited on, laid out left to right by how deep its chain is.
 * Tasks the meeting is about come first, so they are never the ones cut.
 */
function diagramOf(snapshot: WorkflowSnapshot, meeting: Meeting | null): MeetingRoomModel['diagram'] {
  const open = snapshot.tasks.filter((t) => t.column !== 'merged');
  const byId = new Map(open.map((t) => [t.id, t]));
  const edges: DiagramEdge[] = open.flatMap((t) => t.dependsOn.filter((d) => byId.has(d)).map((d) => ({ from: d, to: t.id })));
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));

  const focus = new Set<string>();
  if (meeting) {
    focus.add(meeting.task.id);
    for (const d of byId.get(meeting.task.id)?.dependsOn ?? []) if (byId.has(d)) focus.add(d);
  }

  const depth = new Map<string, number>();
  const layerOf = (t: Task, seen: Set<string> = new Set()): number => {
    const known = depth.get(t.id);
    if (known !== undefined) return known;
    if (seen.has(t.id)) return 0;
    seen.add(t.id);
    const deps = t.dependsOn.flatMap((d) => {
      const dep = byId.get(d);
      return dep ? [layerOf(dep, seen) + 1] : [];
    });
    const layer = Math.max(0, ...deps);
    depth.set(t.id, layer);
    return layer;
  };

  const chosen = open
    .filter((t) => linked.has(t.id) || focus.has(t.id))
    .sort((a, b) => Number(focus.has(b.id)) - Number(focus.has(a.id)))
    .slice(0, DIAGRAM_MAX);
  const kept = new Set(chosen.map((t) => t.id));
  const rows = new Map<number, number>();
  const nodes = chosen
    .map((t) => ({ t, layer: layerOf(t) }))
    .sort((a, b) => a.layer - b.layer || a.t.issueKey.localeCompare(b.t.issueKey, undefined, { numeric: true }))
    .map(({ t, layer }): DiagramNode => {
      const row = rows.get(layer) ?? 0;
      rows.set(layer, row + 1);
      return {
        id: t.id,
        key: t.issueKey,
        title: t.title,
        assignee: nameOf(snapshot, t.assigneeId),
        column: t.column,
        status: COLUMN_LABELS[t.column],
        layer,
        row,
        focus: focus.has(t.id),
      };
    });
  return { nodes, edges: edges.filter((e) => kept.has(e.from) && kept.has(e.to)) };
}

export function meetingRoomModel(snapshot: WorkflowSnapshot): MeetingRoomModel {
  const meeting = roomMeeting(snapshot);
  const progress = PROGRESS_ORDER.map((column) => ({
    column,
    label: column === 'merged' ? 'Done' : COLUMN_LABELS[column],
    count: snapshot.tasks.filter((t) => t.column === column).length,
  }));
  return {
    project: snapshot.projects[0]?.name ?? 'Meeting room',
    agenda: meeting ? agendaOf(snapshot, meeting) : null,
    progress,
    total: snapshot.tasks.length,
    done: snapshot.tasks.filter((t) => t.column === 'merged').length,
    diagram: diagramOf(snapshot, meeting),
  };
}

/** Repaint key: changes only when something drawn changes. */
export function meetingRoomKey(model: MeetingRoomModel): string {
  return JSON.stringify(model);
}
