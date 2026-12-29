import { useEffect, useMemo } from 'react';
import { Color, MeshStandardMaterial, type Texture } from 'three';
import { interactProps } from '../interactable.ts';
import { LANDMARKS } from '../layout.ts';
import { GEOMETRIES, surface } from '../materials.ts';
import type { BoardColumn } from '../screens/board.ts';
import { useFloorScene } from '../floorScene.ts';
import { Solid } from '../Solid.tsx';
import { usePaintedTexture } from '../useTexture.ts';
import { paintWhiteboard } from './paintWhiteboard.ts';

/**
 * The Kanban whiteboard as a real piece of office kit: a glossy melamine
 * board in a brushed aluminium frame with grey corner caps, a pen tray with
 * dry-erase markers and an eraser. The tasks are painted once per change on a
 * single texture, so the whole board is about a dozen meshes and no per-frame work.
 */

const BOARD_SIZE = { height: 1.5, frame: 0.035 } as const;

function boardLandmark() {
  const found = LANDMARKS.find((l) => l.id === 'board');
  if (!found) throw new Error('Unknown landmark board');
  return found;
}

const ALUMINIUM = surface('#c3c8ce', 'metal');
const CORNER = surface('#4a4f57', 'plastic');
const MARKER_BODY = surface('#f4f4f2', 'plastic');
const ERASER_FELT = surface('#2d2f33', 'fabric');
const ERASER_GRIP = surface('#8d939b', 'plastic');
/** Marker caps: black, blue, red, green. */
const CAPS = ['#1c1c22', '#1f5fa8', '#c22f2f', '#1f7a4d'].map((c) => surface(c, 'plastic'));

/** A board surface that is lit like gloss but never so dark the notes can't be read. */
function useBoardMaterial(texture: Texture | null): MeshStandardMaterial {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: texture ? '#ffffff' : '#f4f6f8',
        map: texture,
        emissiveMap: texture,
        emissive: new Color(texture ? '#ffffff' : '#000000'),
        emissiveIntensity: 0.2,
        envMapIntensity: 0.35,
        roughness: 0.3,
        metalness: 0,
        // Tone mapping greys out the paper; the notes should read as crisply as real ones.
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

export function KanbanWall({
  columns,
  heading,
  selected,
  boardKey,
}: {
  columns: readonly BoardColumn[];
  heading: string;
  selected: string | null;
  boardKey: string;
}) {
  const target = boardLandmark();
  const { interactive } = useFloorScene();
  const handlers = interactive ? interactProps(target) : {};
  const width = target.footprint.depth;
  const { height, frame } = BOARD_SIZE;
  const texture = usePaintedTexture(boardKey, () => paintWhiteboard(columns, heading, selected));
  const material = useBoardMaterial(texture);
  const fw = width + frame * 2;
  const fh = height + frame * 2;
  const trayY = -height / 2 - frame - 0.03;

  return (
    <group
      name="board"
      userData={{ interactiveId: 'board' }}
      {...handlers}
      position={[target.footprint.center.x, 1.55, target.footprint.center.z]}
      rotation-y={Math.PI / 2}
    >
      {/* Backer and glossy surface. */}
      <Solid material={CORNER} position={[0, 0, -0.012]} scale={[fw - 0.02, fh - 0.02, 0.016]} castShadow={false} />
      <mesh geometry={GEOMETRIES.plane} material={material} position={[0, 0, 0.002]} scale={[width, height, 1]} receiveShadow />

      {/* Brushed aluminium frame. */}
      <Solid material={ALUMINIUM} position={[0, height / 2 + frame / 2, 0.012]} scale={[fw, frame, 0.03]} />
      <Solid material={ALUMINIUM} position={[0, -height / 2 - frame / 2, 0.012]} scale={[fw, frame, 0.03]} />
      <Solid material={ALUMINIUM} position={[-width / 2 - frame / 2, 0, 0.012]} scale={[frame, height, 0.03]} />
      <Solid material={ALUMINIUM} position={[width / 2 + frame / 2, 0, 0.012]} scale={[frame, height, 0.03]} />
      {([[-1, 1], [1, 1], [-1, -1], [1, -1]] as const).map(([sx, sy]) => (
        <Solid key={`${String(sx)}${String(sy)}`} material={CORNER} position={[(sx * fw) / 2, (sy * fh) / 2, 0.014]} scale={[0.06, 0.06, 0.036]} castShadow={false} />
      ))}

      {/* Pen tray along the bottom, with markers and an eraser. */}
      <Solid material={ALUMINIUM} position={[0, trayY, 0.05]} scale={[width * 0.62, 0.012, 0.09]} />
      <Solid material={ALUMINIUM} position={[0, trayY + 0.016, 0.093]} scale={[width * 0.62, 0.03, 0.006]} castShadow={false} />
      {CAPS.map((cap, i) => {
        const x = -0.7 + i * 0.17;
        return (
          <group key={cap.uuid} position={[x, trayY + 0.017, 0.05]} rotation={[0, 0.04 * (i - 1.5), Math.PI / 2]}>
            <Solid geometry="cylinder" material={MARKER_BODY} position={[0, 0.02, 0]} scale={[0.02, 0.1, 0.02]} />
            <Solid geometry="cylinder" material={cap} position={[0, -0.05, 0]} scale={[0.022, 0.04, 0.022]} castShadow={false} />
          </group>
        );
      })}
      <group position={[0.55, trayY + 0.03, 0.05]} rotation-y={0.12}>
        <Solid material={ERASER_FELT} position={[0, -0.008, 0]} scale={[0.15, 0.016, 0.055]} />
        <Solid material={ERASER_GRIP} position={[0, 0.014, 0]} scale={[0.14, 0.028, 0.05]} />
      </group>
    </group>
  );
}
