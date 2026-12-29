import { Billboard } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3, type Mesh } from 'three';
import { COLORS } from '../../ui/tokens.ts';
import { floorLabel, SIGN } from '../labels.ts';
import { GEOMETRIES } from '../materials.ts';
import type { MarkTone, PresenceLook } from './presentation.ts';

const LABEL_COLORS: Readonly<Record<Exclude<MarkTone, 'none'>, { background: string; text: string }>> = {
  danger: { background: COLORS.danger, text: '#ffffff' },
  amber: { background: COLORS.amber, text: COLORS.ink },
  review: { background: COLORS.review, text: '#ffffff' },
  success: { background: COLORS.success, text: '#ffffff' },
};

const WORLD = new Vector3();
/** Closer than this (metres), the name tag hides so it does not cover the view. */
const NEAR_TAG = 2;

/** Name tag always; a status sign above it, with a coloured dot and words, when the agent needs attention. */
export function Overhead({ look, tag, accent, height = 1.62 }: { look: PresenceLook; tag: string; accent: string; height?: number }) {
  const nameTag = floorLabel(tag, { ...SIGN, dot: accent, round: 0.5 });
  const tagHeight = 0.15;
  const tone = look.mark === 'none' || look.tone === 'none' ? null : look.tone;
  const label = tone ? floorLabel(look.label, { ...SIGN, dot: LABEL_COLORS[tone].background, round: 0.5 }) : null;
  const tagRef = useRef<Mesh>(null);
  // The tag floats at eye height; hide it when the visitor is standing right behind the agent.
  useFrame(({ camera }) => {
    const mesh = tagRef.current;
    if (!mesh) return;
    mesh.getWorldPosition(WORLD);
    mesh.visible = camera.position.distanceTo(WORLD) > NEAR_TAG;
  });
  return (
    <Billboard position={[0, height, 0]}>
      <mesh ref={tagRef} geometry={GEOMETRIES.plane} material={nameTag.material} scale={[tagHeight * nameTag.aspect, tagHeight, 1]} renderOrder={2} />
      {tone && label && (
        <mesh geometry={GEOMETRIES.plane} material={label.material} position={[0, 0.2, 0]} scale={[0.15 * label.aspect, 0.15, 1]} renderOrder={2} />
      )}
    </Billboard>
  );
}

