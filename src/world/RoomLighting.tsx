import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useLiveSky } from './liveSky.ts';

/** Environment light per unit of sky fill: the room map is bright, so it stays a soft fill. */
export const ENVIRONMENT_PER_HEMI = 0.8;

/**
 * Image-based light for every physically based surface: a prefiltered map of
 * a softly lit room, generated once on the GPU (no download). It gives metal
 * and glass something to reflect and fills shadows the way bounced light
 * does. Its strength follows the live sky, so night floors stay dim.
 */
export function RoomLighting() {
  const get = useThree((s) => s.get);
  const live = useLiveSky();
  useEffect(() => {
    const { gl, scene } = get();
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = target.texture;
    return () => {
      scene.environment = null;
      target.dispose();
    };
  }, [get]);
  useFrame(({ scene }) => {
    scene.environmentIntensity = live.hemiIntensity * ENVIRONMENT_PER_HEMI;
  });
  return null;
}
