import type { AgentId, Task, WorkflowEvent, WorkflowSnapshot } from '../../domain/index.ts';
import { GLASS_PARTITIONS, MEETING_CHAIRS, MEETING_TABLE, type Point2 } from '../layout.ts';
import { dedupe, seatOf } from './errands.ts';
import { findRoute } from './routes.ts';

/**
 * Meetings in the glass meeting room, derived from workflow events. A meeting
 * is only ever drawn from an event that names the people who need to talk:
 *
 * - `help_requested` on a task that is still blocked: its assignee meets the
 *   assignees of the unfinished tasks it depends on.
 * - `changes_requested` on a pull request that is still open: its author meets
 *   its reviewer.
 *
 * It lasts `MEETING_MS` on the scenario clock after the event, and ends early
 * when the reason goes away (the task unblocks, the pull request closes).
 * Nothing else starts one: with no such event the room stays free. Pure and
 * presentation only; it never changes workflow state.
 */

/** How long a meeting lasts after the event that called it, on the scenario clock. */
export const MEETING_MS = 20 * 60_000;

export type MeetingKind = 'unblock' | 'review';

export interface Meeting {
  /** The event that called the meeting. */
  readonly id: string;
  readonly kind: MeetingKind;
  /** Short title, e.g. `Unblock LN-4`. */
  readonly title: string;
  readonly task: Pick<Task, 'id' | 'issueKey' | 'title'>;
  /** Who is in the room, the person who called it first. Never more than the table seats. */
  readonly attendees: readonly AgentId[];
  /** The event's own words, for the agenda. */
  readonly note: string;
  readonly startedAt: string;
}

function live(event: WorkflowEvent, now: number): boolean {
  const age = now - Date.parse(event.timestamp);
  return age >= 0 && age < MEETING_MS;
}

function meetingFor(snapshot: WorkflowSnapshot, event: WorkflowEvent): Meeting | null {
  const task = snapshot.tasks.find((t) => t.id === event.links.taskId);
  if (!task) return null;
  const base = { id: event.id, task: { id: task.id, issueKey: task.issueKey, title: task.title }, note: event.message, startedAt: event.timestamp };

  if (event.type === 'help_requested') {
    if (task.column !== 'blocked' || !task.assigneeId) return null;
    const helpers = task.dependsOn.flatMap((id) => {
      const dep = snapshot.tasks.find((t) => t.id === id);
      return dep?.assigneeId && dep.column !== 'merged' ? [dep.assigneeId] : [];
    });
    const attendees = [...new Set([task.assigneeId, ...helpers])];
    if (attendees.length < 2) return null;
    return { ...base, kind: 'unblock', title: `Unblock ${task.issueKey}`, attendees };
  }

  if (event.type === 'changes_requested') {
    const pr = snapshot.pullRequests.find((p) => p.id === event.links.pullRequestId);
    if (pr?.state !== 'open' || !pr.reviewerId || pr.reviewerId === pr.authorId) return null;
    return { ...base, kind: 'review', title: `Review of ${task.issueKey}`, attendees: [pr.authorId, pr.reviewerId] };
  }

  return null;
}

/**
 * The meeting in the room right now, or null. One room, so the most recent
 * meeting wins; only agents on this floor's team take part.
 */
export function roomMeeting(snapshot: WorkflowSnapshot, team: readonly AgentId[] = snapshot.agents.map((a) => a.id)): Meeting | null {
  const now = Date.parse(snapshot.clock.now);
  const onTeam = new Set(team);
  for (let i = snapshot.events.length - 1; i >= 0; i--) {
    const event = snapshot.events[i];
    if (!event || !live(event, now)) continue;
    const meeting = meetingFor(snapshot, event);
    if (!meeting) continue;
    const attendees = meeting.attendees.filter((id) => onTeam.has(id)).slice(0, MEETING_TABLE.chairs);
    if (attendees.length >= 2) return { ...meeting, attendees };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Where attendees sit and how they get there.

/**
 * Chairs (`MEETING_CHAIRS`) in the order they fill: the south side first, so
 * people face the door and each other, then the north side, then the ends.
 */
export const CHAIR_ORDER: readonly number[] = [4, 1, 3, 0, 5, 2, 6, 7];

/** How far a seated person sits forward of the chair's centre, towards the table. */
const SIT_FORWARD = 0.12;

/** The meeting room's doorway: the gap in its north glass wall. */
export function meetingDoor(): Point2 {
  const north = GLASS_PARTITIONS.find((p) => p.id === 'meeting-north');
  const east = GLASS_PARTITIONS.find((p) => p.id === 'meeting-east');
  if (!north || !east) return { x: MEETING_TABLE.center.x + 3, z: MEETING_TABLE.center.z - 2.25 };
  return { x: (north.to.x + east.from.x) / 2, z: north.to.z };
}

export interface MeetingSeat {
  readonly chair: number;
  readonly position: Point2;
  /** Faces the table. */
  readonly yaw: number;
  /** Where they stand before sitting down. */
  readonly approach: Point2;
}

export function meetingSeat(chair: number): MeetingSeat {
  const c = MEETING_CHAIRS[chair] ?? MEETING_CHAIRS[0];
  if (!c) throw new Error('No meeting chairs');
  const position = { x: c.x - Math.sin(c.yaw) * SIT_FORWARD, z: c.z - Math.cos(c.yaw) * SIT_FORWARD };
  return { chair, position, yaw: c.yaw, approach: c.approach };
}

/** The seat for the `index`th attendee. */
export function attendeeSeat(index: number): MeetingSeat {
  return meetingSeat(CHAIR_ORDER[index % CHAIR_ORDER.length] ?? 0);
}

/**
 * Desk chair to a meeting chair: across the office to the room's doorway,
 * in, round the table to just behind the chair, and into the seat.
 */
export function meetingRoute(slot: Point2, seat: MeetingSeat): Point2[] {
  const door = meetingDoor();
  const inside = { x: door.x, z: door.z + 0.7 };
  // Through the open office and inside the room the way is found round the furniture.
  const outside = { x: door.x, z: door.z - 0.5 };
  const toDoor = findRoute(seatOf(slot), outside) ?? [seatOf(slot), outside];
  const toChair = findRoute(inside, seat.approach) ?? [inside, seat.approach];
  return dedupe([...toDoor, ...toChair, seat.approach, seat.position]);
}
