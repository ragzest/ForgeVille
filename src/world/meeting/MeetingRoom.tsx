import { useEffect, useMemo } from 'react';
import { Color, MeshStandardMaterial, type Texture } from 'three';
import { COLORS } from '../../ui/tokens.ts';
import { onGlowLayer } from '../glow.ts';
import { FLOOR, MEETING_DISPLAY, MEETING_WHITEBOARD } from '../layout.ts';
import { GEOMETRIES, MATERIALS, surface } from '../materials.ts';
import { Solid } from '../Solid.tsx';
import { usePaintedTexture } from '../useTexture.ts';
import { meetingRoomKey, type MeetingRoomModel } from './meetingRoom.ts';
import { paintMeetingDisplay, paintMeetingWhiteboard } from './paintMeetingRoom.ts';

/**
 * The meeting room's working kit: a 75-inch display on the south wall with the
 * agenda and sprint progress, and a mobile whiteboard by the glass with the
 * open work's dependencies in marker. Both read the room model; both repaint
 * only when it changes, so they cost nothing per frame.
 */


const ALUMINIUM = surface('#c3c8ce', 'metal');
const CASTER = surface('#2d2f33', 'plastic');

function useBoardMaterial(texture: Texture | null): MeshStandardMaterial {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: '#ffffff',
        map: texture,
        emissiveMap: texture,
        emissive: new Color(texture ? '#ffffff' : '#000000'),
        emissiveIntensity: 0.18,
        envMapIntensity: 0.35,
        roughness: 0.3,
        metalness: 0,
        toneMapped: false,
      }),
    [texture],
  );
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  return material;
}

function WallDisplay({ model, modelKey }: { model: MeetingRoomModel; modelKey: string }) {
  const texture = usePaintedTexture(`display|${modelKey}`, () => paintMeetingDisplay(model));
  const { x, y, width, height } = MEETING_DISPLAY;
  return (
    // Hung on the south wall's inner face, facing north into the room.
    <group name="meeting-display" position={[x, y, FLOOR.depth / 2 - 0.035]} rotation-y={Math.PI}>
      <Solid material={MATERIALS.bezel} position={[0, 0, 0]} scale={[width + 0.03, height + 0.03, 0.045]} castShadow={false} />
      <mesh ref={onGlowLayer} geometry={GEOMETRIES.plane} position={[0, 0, 0.024]} scale={[width, height, 1]}>
        {texture ? <meshBasicMaterial map={texture} toneMapped={false} /> : <meshBasicMaterial color={COLORS.screen} />}
      </mesh>
      {/* A soundbar under the screen. */}
      <Solid material={MATERIALS.bezel} position={[0, -height / 2 - 0.1, 0.01]} scale={[width * 0.6, 0.07, 0.08]} castShadow={false} />
    </group>
  );
}

function MobileWhiteboard({ model, modelKey }: { model: MeetingRoomModel; modelKey: string }) {
  const texture = usePaintedTexture(`whiteboard|${modelKey}`, () => paintMeetingWhiteboard(model));
  const material = useBoardMaterial(texture);
  const { center, facing, width, height, bottom } = MEETING_WHITEBOARD;
  const mid = bottom + height / 2;
  const frame = 0.03;
  return (
    <group name="meeting-whiteboard" position={[center.x, 0, center.z]} rotation-y={facing}>
      {/* Two-sided board on a steel frame, with lockable castors. */}
      <Solid material={ALUMINIUM} position={[0, mid, 0]} scale={[width + frame * 2, height + frame * 2, 0.035]} />
      <mesh geometry={GEOMETRIES.plane} material={material} position={[0, mid, 0.019]} scale={[width, height, 1]} receiveShadow />
      {[-1, 1].map((side) => (
        <group key={side} position={[(side * (width + 0.08)) / 2, 0, 0]}>
          <Solid geometry="cylinder" material={ALUMINIUM} position={[0, (mid + height / 2 + 0.05) / 2, 0]} scale={[0.035, mid + height / 2 + 0.05, 0.035]} />
          <Solid material={ALUMINIUM} position={[0, 0.1, 0]} scale={[0.05, 0.04, 0.55]} castShadow={false} />
          {[-1, 1].map((end) => (
            <Solid key={end} geometry="sphere" material={CASTER} position={[0, 0.04, end * 0.25]} scale={[0.06, 0.07, 0.06]} castShadow={false} />
          ))}
        </group>
      ))}
      {/* Pen tray. */}
      <Solid material={ALUMINIUM} position={[0, bottom - 0.02, 0.05]} scale={[width * 0.5, 0.012, 0.08]} castShadow={false} />
      {['#1c1c22', '#1f5fa8', '#c22f2f'].map((cap, i) => (
        <Solid key={cap} geometry="cylinder" material={surface(cap, 'plastic')} position={[-0.15 + i * 0.14, bottom - 0.002, 0.05]} rotation={[0, 0, Math.PI / 2]} scale={[0.02, 0.12, 0.02]} castShadow={false} />
      ))}
    </group>
  );
}

export function MeetingRoom({ model }: { model: MeetingRoomModel }) {
  const key = meetingRoomKey(model);
  return (
    <group name="meeting-room">
      <WallDisplay model={model} modelKey={key} />
      <MobileWhiteboard model={model} modelKey={key} />
    </group>
  );
}
