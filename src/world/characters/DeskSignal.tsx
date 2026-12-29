import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, MeshBasicMaterial } from 'three';
import { glowLayerWhen } from '../glow.ts';
import type { Point2 } from '../layout.ts';
import { GEOMETRIES, MATERIALS } from '../materials.ts';
import { Solid } from '../Solid.tsx';
import { SIGNAL_COLOR, SIGNAL_OFFSET, signalLevel, type SignalState } from './deskSignal.ts';

/** The status light on an agent's monitor. One small mesh pair per desk; only a blocked one changes per frame. */
export function DeskSignal({ slot, state, reducedMotion }: { slot: Point2; state: SignalState; reducedMotion: boolean }) {
  const lens = useMemo(() => new MeshBasicMaterial({ color: SIGNAL_COLOR[state], toneMapped: false }), [state]);
  useEffect(
    () => () => {
      lens.dispose();
    },
    [lens],
  );
  const lit = new Color(SIGNAL_COLOR[state]);
  const dark = new Color(SIGNAL_COLOR.off);
  useFrame(({ clock }) => {
    if (state !== 'blocked' || reducedMotion) return;
    lens.color.copy(dark).lerp(lit, signalLevel(state, clock.elapsedTime, reducedMotion));
  });
  const { x, y, z } = SIGNAL_OFFSET;
  return (
    <group name="desk-signal" userData={{ signal: state }} position={[slot.x + x, y, slot.z + z]}>
      <Solid material={MATERIALS.bezel} position={[0, -0.012, 0]} scale={[0.05, 0.02, 0.04]} castShadow={false} />
      <mesh ref={glowLayerWhen(state !== 'off')} geometry={GEOMETRIES.sphere} material={lens} position={[0, 0.008, 0]} scale={[0.036, 0.03, 0.036]} />
    </group>
  );
}
