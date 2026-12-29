import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import { Vector3, type Group } from 'three';
import { Overhead } from '../characters/Overhead.tsx';
import type { CharacterProps } from '../characters/types.ts';
import { alongPath, errandAt, pathLength, rejoin, seatOf, WALK_SPEED, type ErrandFrame, type ErrandPlan } from '../characters/errands.ts';
import type { Point2 } from '../layout.ts';
import { interactProps } from '../interactable.ts';
import { listenerFocus, speakerAt } from '../characters/meetingTalk.ts';
import { activityFor, MEETING_MOODS, personFor, seatedIdleClip, SEATED_CLIPS, SPEAKER_MOODS, type Activity } from './cast.ts';
import { Person } from './Person.tsx';

/** How far south of the seat centre the person sits; negative pulls them in so the hands reach the keys. */
export const SEAT_BACK = -0.12;
/** Name tag height over a seated and a standing person. */
const TAG_SEATED = 1.55;
const TAG_STANDING = 2.0;
/** Eye height of someone seated at the meeting table. */
const SEATED_EYES = 1.18;

/** Where someone is headed when not on an errand: their own desk, or a meeting. */
type Place = { readonly kind: 'desk' } | { readonly kind: 'meeting'; readonly id: string };

interface Walk {
  readonly path: readonly Point2[];
  readonly length: number;
  readonly since: number;
  readonly to: Place;
}

const DESK: Place = { kind: 'desk' };

const startWalk = (path: readonly Point2[], since: number, to: Place): Walk => ({ path, length: pathLength(path), since, to });

const samePlace = (a: Place, b: Place) => a.kind === b.kind && (a.kind === 'desk' || (b.kind === 'meeting' && a.id === b.id));

/**
 * An agent as a realistic person. They sit at their desk working, run small
 * errands when idle, and walk to the meeting room when a workflow event calls
 * them there. Every change of plan is walked, never jumped: a task that arrives
 * mid-errand brings them back to their desk from wherever they are.
 * Where they are and which clip plays come from the derived look, the errand
 * plan and the meeting; nothing here writes workflow state.
 */
export function Worker({ agentId, name, slot, accent, tag, look, errand, meeting, pace, phase, index }: CharacterProps & { index: number }) {
  const body = useRef<Group>(null);
  const tagGroup = useRef<Group>(null);
  const running = useRef<{ plan: ErrandPlan; since: number } | null>(null);
  const place = useRef<Place>(meeting ? { kind: 'meeting', id: meeting.id } : { kind: 'desk' });
  const walk = useRef<Walk | null>(null);
  /** The route to the current or last meeting, to walk back along when it ends. */
  const lastRoute = useRef<readonly Point2[]>(meeting?.route ?? []);
  const activity = useRef<Activity>(activityFor(look, null));
  /** Whom they look at in a meeting; null elsewhere. */
  const lookAt = useRef<Vector3 | null>(null);
  const focusPoint = useMemo(() => new Vector3(), []);
  const person = personFor(index);
  const seat = seatOf(slot);
  // Reduced motion: people still go where the work puts them, but hold a pose.
  const reduced = look.motion === 'none';
  const meetingId = meeting?.id ?? null;
  const walkActivity = useMemo<Activity>(() => ({ clip: 'walk', typing: false, rate: pace / WALK_SPEED }), [pace]);
  const target = useMemo<Place>(() => (meetingId ? { kind: 'meeting', id: meetingId } : DESK), [meetingId]);

  useFrame(({ clock }) => {
    const b = body.current;
    if (!b) return;
    const now = clock.elapsedTime;
    // Where the body is right now, to start any new walk from.
    const here = (): Point2 => ({ x: b.position.x, z: b.position.z - (place.current.kind === 'desk' && !walk.current ? SEAT_BACK : 0) });

    // An errand cut short (a task arrived, a meeting was called, the plan changed): walk back from where they stand.
    const wanted = meeting ? null : errand;
    if (running.current && running.current.plan !== wanted) {
      const frame = errandAt(running.current.plan, now - running.current.since);
      if (frame) walk.current = startWalk(rejoin([...running.current.plan.path].reverse(), frame.position), now, DESK);
      running.current = null;
    }

    // A new destination: set off along the route from wherever they are.
    const heading = walk.current?.to ?? place.current;
    if (!samePlace(heading, target)) {
      if (reduced) {
        walk.current = null;
        place.current = target;
      } else if (target.kind === 'meeting') {
        walk.current = startWalk(rejoin(meeting?.route ?? [], here()), now, target);
      } else {
        // Back from the meeting, along the way they came.
        walk.current = startWalk(rejoin([...lastRoute.current].reverse(), here()), now, target);
      }
    }
    if (meeting) lastRoute.current = meeting.route;

    // Walking: along the path at their own pace, then settle into the place.
    let walking: { position: Point2; yaw: number } | null = null;
    if (walk.current) {
      const w = walk.current;
      const done = (now - w.since) * pace;
      if (done >= w.length) {
        place.current = w.to;
        walk.current = null;
      } else {
        walking = alongPath(w.path, done);
      }
    }

    // A fresh errand plan starts only once they are settled at their desk.
    if (!walk.current && place.current.kind === 'desk' && wanted && running.current?.plan !== wanted) {
      running.current = { plan: wanted, since: now };
    }
    const errandFrame: ErrandFrame | null =
      !walking && place.current.kind === 'desk' && running.current ? errandAt(running.current.plan, now - running.current.since) : null;

    // Replace the activity only when it changes, so steady frames allocate nothing.
    const act = (next: Activity) => {
      const cur = activity.current;
      if (cur.clip !== next.clip || cur.typing !== next.typing || cur.rate !== next.rate) activity.current = next;
    };
    const t = now + phase;
    lookAt.current = null;
    if (walking) {
      act(walkActivity);
      b.position.set(walking.position.x, 0, walking.position.z);
      b.rotation.y = walking.yaw;
    } else if (place.current.kind === 'meeting' && meeting) {
      // Turns pass around the table: the speaker explains, the others listen and look at them.
      const count = meeting.table.length;
      const speaking = speakerAt(meeting.id, count, now) === meeting.place;
      act({ clip: reduced ? 'sit-think' : seatedIdleClip(agentId, t, speaking ? SPEAKER_MOODS : MEETING_MOODS), typing: false });
      const other = meeting.table[listenerFocus(meeting.id, count, meeting.place, now)];
      lookAt.current = other && count > 1 ? focusPoint.set(other.x, SEATED_EYES, other.z) : null;
      b.position.set(meeting.seat.position.x, 0, meeting.seat.position.z);
      b.rotation.y = meeting.seat.yaw;
    } else if (errandFrame) {
      act(activityFor(look, errandFrame));
      b.position.set(errandFrame.position.x, errandFrame.lift, errandFrame.position.z);
      b.rotation.y = errandFrame.yaw;
    } else {
      const base = activityFor(look, null);
      // Idle at the desk: drift between leaning back, thinking and reading, never one loop.
      act(look.pose === 'leaning-back' && !reduced ? { clip: seatedIdleClip(agentId, t), typing: false } : base);
      b.position.set(seat.x, 0, seat.z + SEAT_BACK);
      b.rotation.y = 0;
    }
    if (tagGroup.current) tagGroup.current.position.y = SEATED_CLIPS.has(activity.current.clip) ? 0 : TAG_STANDING - TAG_SEATED;
  });

  return (
    <group
      ref={body}
      name={`character:${agentId}`}
      userData={{ agentId, name, pose: look.pose, meeting: meeting?.id ?? null }}
      position={[seat.x, 0, seat.z]}
      {...interactProps({ id: `desk:${agentId}`, label: `${name}'s desk` })}
    >
      {/* The models face +z; agents face their desk, to the north (-z). */}
      <group rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}>
          <Person person={person} activity={activity} phase={phase} still={reduced} lookAt={lookAt} />
        </Suspense>
      </group>
      <group ref={tagGroup}>
        <Overhead look={look} tag={tag} accent={accent} height={TAG_SEATED} />
      </group>
    </group>
  );
}
