import { useFrame } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import type { Group } from 'three';
import type { Activity } from '../people/cast.ts';
import { Person } from '../people/Person.tsx';
import { visitorBody } from './visitorBody.ts';


const WALK: Activity = { clip: 'walk', typing: false };
const STAND: Activity = { clip: 'stand', typing: false };

/**
 * The visitor as a real person: seen from the shoulder camera and from the
 * overview. Same rigged people and clips as the agents, so nothing about the
 * visitor looks like a game marker.
 */
export function Visitor({ still }: { still: boolean }) {
  const group = useRef<Group>(null);
  const activity = useRef<Activity>(STAND);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = visitorBody.visible;
    g.position.set(visitorBody.x, 0, visitorBody.z);
    // The models face +z; yaw 0 faces -z.
    g.rotation.set(0, visitorBody.yaw + Math.PI, 0);
    activity.current = visitorBody.moving ? WALK : STAND;
  });
  return (
    <group ref={group} name="visitor" visible={false}>
      <Suspense fallback={null}>
        <Person person={{ id: 'm-tee', body: 'm' }} activity={activity} phase={0.3} still={still} />
      </Suspense>
    </group>
  );
}
