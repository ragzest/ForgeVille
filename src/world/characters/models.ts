import { isCelebrating, presenceInputFor, presenceOf, type WorkflowSnapshot } from '../../domain/index.ts';
import { runtimeStyle } from '../../ui/runtimes.ts';
import { CHARACTER_COLORS, HAIR_COLORS } from '../../ui/tokens.ts';
import { deskAssignments } from '../layout.ts';
import type { CharacterProps } from './types.ts';
import { errandPlan, walkPace } from './errands.ts';
import { attendeeSeat, meetingRoute, roomMeeting } from './meetings.ts';
import { accessoryFor, presenceLook, type PresenceLook } from './presentation.ts';
import { CLI_NAME } from '../../live/feed.ts';
import type { OfficeDesk } from '../../office/officeState.ts';

export type CharacterModel = Omit<CharacterProps, 'phase'>;

/** The merge event an agent is celebrating, if any: its id keys one confetti burst. */
function celebratedMerge(snapshot: WorkflowSnapshot, agentId: string): string | null {
  if (!isCelebrating(snapshot, agentId)) return null;
  const merges = snapshot.events
    .filter((e) => e.type === 'pull_request_merged' && e.links.agentId === agentId)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  return merges[merges.length - 1]?.id ?? null;
}

/**
 * One character per desk, posed from derived presence and the celebration hint.
 * Idle agents get an errand plan and a fresh merge gets a confetti burst, both
 * off under reduced motion. Pure: reads the snapshot, never changes it. `agents` limits the cast to one
 * floor's team (defaults to everyone in the snapshot).
 */
export function characterModels(
  snapshot: WorkflowSnapshot,
  reducedMotion: boolean,
  agents: WorkflowSnapshot['agents'] = snapshot.agents,
): CharacterModel[] {
  const meeting = roomMeeting(snapshot, agents.map((a) => a.id));
  const desks = deskAssignments(agents);
  // Only a calm, idle agent wanders off; never one that is blocked, reviewing, celebrating or in a meeting.
  const wanders = desks.map(
    (desk) => !reducedMotion && !meeting?.attendees.includes(desk.agentId) && presenceOf(snapshot, desk.agentId) === 'idle' && !isCelebrating(snapshot, desk.agentId),
  );
  // The first idle agents get a phone booth each; the rest call from a window.
  const callers = desks.map((_, i) => wanders.slice(0, i).filter(Boolean).length);
  const table = meeting ? meeting.attendees.map((_, k) => attendeeSeat(k).position) : [];
  return desks.map((desk, i) => {
    const place = meeting ? meeting.attendees.indexOf(desk.agentId) : -1;
    const seat = place >= 0 ? attendeeSeat(place) : null;
    const agent = agents.find((a) => a.id === desk.agentId);
    const name = agent?.name ?? desk.agentId;
    const task = presenceInputFor(snapshot, desk.agentId).task;
    const presence = presenceOf(snapshot, desk.agentId);
    const celebrating = isCelebrating(snapshot, desk.agentId);
    return {
      agentId: desk.agentId,
      name,
      slot: desk.slot,
      accessory: accessoryFor(agent?.avatar ?? '', i),
      shirt: CHARACTER_COLORS[i % CHARACTER_COLORS.length] ?? CHARACTER_COLORS[0],
      hair: HAIR_COLORS[i % HAIR_COLORS.length] ?? HAIR_COLORS[0],
      accent: runtimeStyle(agent?.runtimeLabel ?? '').accent,
      tag: task ? `${name} · ${task.issueKey}` : name,
      look: presenceLook(presence, { celebrating, reducedMotion }),
      meeting: meeting && seat ? { id: meeting.id, seat, route: meetingRoute(desk.slot, seat), place, table } : null,
      pace: walkPace(desk.agentId),
      errand: wanders[i] ? errandPlan(desk.agentId, desk.slot, snapshot.clock.now, i, callers[i]) : null,
      confetti: reducedMotion ? null : celebratedMerge(snapshot, desk.agentId),
    };
  });
}

/** The owner's turn in a real session: leaning back, an hourglass saying so. */
export const YOUR_TURN_LOOK: PresenceLook = { pose: 'leaning-back', mark: 'hourglass', tone: 'amber', label: 'Your turn', motion: 'sway' };

/**
 * People at the desks of the owner's real coding sessions (LS-04): typing
 * while the session writes, leaning back with "Your turn" once it has replied,
 * resting when quiet. They stay at their desks: nothing about a real session
 * says where anyone walks. GitHub people's desks stay empty.
 */
export function sessionCharacters(team: readonly { id: string; name: string }[], desks: readonly OfficeDesk[], reducedMotion: boolean): CharacterModel[] {
  return deskAssignments(team).flatMap((desk, i) => {
    const office = desks.find((d) => d.id === `desk:${desk.agentId}`);
    const session = office?.session;
    // Seated: the owner's real sessions, and every agent the owner hired (RA-05).
    if (!office || (!session && office.occupant !== 'hired-agent')) return [];
    const hiredLook = office.behaviour === 'working' || office.behaviour === 'reviewing' ? presenceLook(office.behaviour, { celebrating: false, reducedMotion }) : presenceLook('idle', { celebrating: false, reducedMotion });
    const look = !session ? hiredLook : session.state === 'working' ? presenceLook('working', { celebrating: false, reducedMotion }) : session.state === 'waiting' ? YOUR_TURN_LOOK : presenceLook('idle', { celebrating: false, reducedMotion });
    const tool = session ? CLI_NAME[session.meta.cli] : office.tablet.role.includes('Codex') ? 'Codex' : 'Claude Code';
    return [
      {
        agentId: desk.agentId,
        name: office.tablet.name,
        slot: desk.slot,
        accessory: accessoryFor('', i),
        shirt: CHARACTER_COLORS[i % CHARACTER_COLORS.length] ?? CHARACTER_COLORS[0],
        hair: HAIR_COLORS[i % HAIR_COLORS.length] ?? HAIR_COLORS[0],
        accent: runtimeStyle(tool).accent,
        tag: office.tablet.name,
        look: reducedMotion ? { ...look, motion: 'none' } : look,
        meeting: null,
        pace: walkPace(desk.agentId),
        errand: null,
        confetti: null,
      },
    ];
  });
}
