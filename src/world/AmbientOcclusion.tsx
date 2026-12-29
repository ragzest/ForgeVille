import { useFrame, useThree } from '@react-three/fiber';
import { N8AOPass } from 'n8ao';
import { useEffect, useMemo } from 'react';
import { HalfFloatType } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { setBaseRender } from './baseRender.ts';
import { forcesAmbientOcclusion, isSoftwareRenderer } from './quality.ts';

/**
 * Medium and High, on a real GPU: screen-space ambient occlusion (N8AO, CC0) darkens
 * corners, the floor under desks and chairs, and where people meet their
 * seats, the soft shade real rooms have and direct light alone misses.
 *
 * N8AO draws the office into its own half-float buffer (with depth), shades
 * it at half resolution, and the output pass applies the usual AgX tone
 * mapping, so colours match Low. High's glow pass draws on top of this frame.
 */
export function AmbientOcclusion({ glow }: { glow: boolean }) {
  const gl = useThree((s) => s.gl);
  // Software rendering (no GPU) would pay double for a subtle effect: skip it there, unless `?debug=ao`.
  const software = useMemo(() => {
    const context = gl.getContext();
    const info = context.getExtension('WEBGL_debug_renderer_info');
    const name: unknown = context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER);
    return isSoftwareRenderer(String(name)) && !forcesAmbientOcclusion(window.location.search);
  }, [gl]);
  return software ? null : <AoComposer glow={glow} />;
}

function AoComposer({ glow }: { glow: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.renderTarget1.texture.type = HalfFloatType;
    c.renderTarget2.texture.type = HalfFloatType;
    const ao = new N8AOPass(scene, camera, 1, 1);
    Object.assign(ao.configuration, {
      // Metres: about the gap between a chair and the desk.
      aoRadius: 0.9,
      distanceFalloff: 0.6,
      intensity: 3.5,
      aoSamples: 8,
      denoiseSamples: 4,
      denoiseRadius: 8,
      halfRes: true,
      gammaCorrection: false,
    });
    c.addPass(ao);
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera]);

  useEffect(() => {
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
  }, [composer, size, dpr]);

  useEffect(() => {
    setBaseRender(() => {
      composer.render();
    });
    return () => {
      setBaseRender(null);
      composer.dispose();
    };
  }, [composer]);

  // Without the glow pass, this owns the frame (priority 1 skips the default render).
  useFrame(({ gl }) => {
    if (glow) return;
    // Count every pass's draws, not just the last one's, for `?debug=perf`.
    gl.info.autoReset = false;
    gl.info.reset();
    composer.render();
  }, 1);

  const get = useThree((s) => s.get);
  useEffect(
    () => () => {
      get().gl.info.autoReset = true;
    },
    [get],
  );

  return null;
}
