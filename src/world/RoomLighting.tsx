import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PMREMGenerator, type WebGLRenderTarget } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { useLiveSky } from './liveSky.ts';

/** Environment light per unit of sky fill: the room map is bright, so it stays a soft fill. */
export const ENVIRONMENT_PER_HEMI = 1.3;

/** A photographed office interior (Poly Haven, CC0; see `public/assets/CREDITS.md`), 512 × 256. */
export const OFFICE_HDRI = `${import.meta.env.BASE_URL}assets/env/office.hdr`;

/**
 * Image-based light for every physically based surface. A generated room map
 * lights the first frames; the photographed office replaces it once loaded
 * (about 350 kB), giving skin, metal and glass real light to reflect and
 * filling shadows the way bounced light does. Its strength follows the live
 * sky, so night floors stay dim.
 */
export function RoomLighting() {
  const get = useThree((s) => s.get);
  const live = useLiveSky();
  useEffect(() => {
    const { gl, scene } = get();
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    let target: WebGLRenderTarget = pmrem.fromScene(room, 0.04);
    room.dispose();
    scene.environment = target.texture;
    let live = true;
    new HDRLoader().load(
      OFFICE_HDRI,
      (hdr) => {
      if (!live) {
        hdr.dispose();
        pmrem.dispose();
        return;
      }
      const photo = pmrem.fromEquirectangular(hdr);
      hdr.dispose();
      pmrem.dispose();
      target.dispose();
      target = photo;
      scene.environment = photo.texture;
      },
      undefined,
      // Without the photo, the generated room stays.
      () => {
        pmrem.dispose();
      },
    );
    return () => {
      live = false;
      scene.environment = null;
      target.dispose();
    };
  }, [get]);
  useFrame(({ scene }) => {
    scene.environmentIntensity = live.hemiIntensity * ENVIRONMENT_PER_HEMI;
  });
  return null;
}
