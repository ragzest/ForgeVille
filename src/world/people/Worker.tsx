import { useFrame } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import type { Group } from 'three';
import { Overhead } from '../characters/Overhead.tsx';
import type { CharacterProps } from '../characters/types.ts';
import { errandAt, seatOf, type ErrandPlan } from '../characters/errands.ts';
import { interactProps } from '../interactable.ts';
import { activityFor, personFor, SEATED_CLIPS, type Activity } from './cast.ts';
import { Person } from './Person.tsx';

/** How far south of the seat centre the person sits; negative pulls them in so the hands reach the keys. */
export const SEAT_BACK = -0.12;
/** Name tag height over a seated and a standing person. */
const TAG_SEATED = 1.55;
const TAG_STANDING = 2.0;

/**
 * An agent as a realistic person: sits at their desk working, or walks off on
 * an errand. Where they are and which clip plays come from the derived look
 * and the errand plan; nothing here writes workflow state.
 */
export function Worker({ agentId, name, slot, accent, tag, look, errand, phase, index }: CharacterProps & { index: number }) {
  const body = useRef<Group>(null);
  const tagGroup = useRef<Group>(null);
  const running = useRef<{ plan: ErrandPlan; since: number } | null>(null);
  const activity = useRef<Activity>(activityFor(look, null));
  const person = personFor(agentId, index);
  const seat = seatOf(slot);
  const still = look.motion === 'none' && !errand;

  useFrame(({ clock }) => {
    const b = body.current;
    if (!b) return;
    const now = clock.elapsedTime;
    if (!errand) running.current = null;
    const frame = running.current ? errandAt(running.current.plan, now - running.current.since) : null;
    if (errand && !frame && running.current?.plan !== errand) running.current = { plan: errand, since: now };
    activity.current = activityFor(look, frame);
    if (frame) {
      b.position.set(frame.position.x, 0, frame.position.z);
      b.rotation.y = frame.yaw;
    } else {
      b.position.set(seat.x, 0, seat.z + SEAT_BACK);
      b.rotation.y = 0;
    }
    if (tagGroup.current) tagGroup.current.position.y = SEATED_CLIPS.has(activity.current.clip) ? 0 : TAG_STANDING - TAG_SEATED;
  });

  return (
    <group
      ref={body}
      name={`character:${agentId}`}
      userData={{ agentId, name, pose: look.pose }}
      position={[seat.x, 0, seat.z]}
      {...interactProps({ id: `desk:${agentId}`, label: `${name}'s desk` })}
    >
      {/* The models face +z; agents face their desk, to the north (-z). */}
      <group rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}>
          <Person person={person} activity={activity} phase={phase} still={still} />
        </Suspense>
      </group>
      <group ref={tagGroup}>
        <Overhead look={look} tag={tag} accent={accent} height={TAG_SEATED} />
      </group>
    </group>
  );
}
