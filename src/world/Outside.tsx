import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  MeshBasicMaterial,
  PointsMaterial,
  ShaderMaterial,
  Vector3,
  type AmbientLight,
  type DirectionalLight,
  type HemisphereLight,
  type IUniform,
  type Mesh,
} from 'three';
import { STOREY_HEIGHT } from './building.ts';
import { useLiveSky } from './liveSky.ts';
import { GEOMETRIES } from './materials.ts';
import { useFloorScene } from './floorScene.ts';
import { useSceneQuality } from './qualityContext.ts';
import { patchTriangles, sunPatches } from './sunlight.ts';
import { FACADE_STYLES, facadeUvs, skylineTowers, towerLots, towerMasses, towerRect, towerStyle, towerTint } from './city.ts';
import { StreetTrees } from './Trees.tsx';
import { StreetGround } from './StreetGround.tsx';
import { streetTrees } from './streets.ts';

const TOWERS = towerLots();
/** The near lots and a taller far ring: the whole skyline. */
const SKYLINE = [...TOWERS, ...skylineTowers(44, TOWERS)];
const STREET_TREES = streetTrees(TOWERS.map(towerRect));

/**
 * Everything beyond the windows: a physically based sky with soft clouds by
 * day, a gradient sky with a moon and stars at night, the ground far below
 * upper floors, trees, and a ring of glass-and-concrete towers. The towers
 * and trees are each merged into one mesh, so the whole city is a handful of
 * draw calls. Deterministic, so every load looks the same.
 * Sky, fog, and lights follow the live sky (`liveSky.ts`), which eases
 * between moods when the clock-driven sky changes.
 */

const hash = (n: number) => {
  const x = Math.sin(n * 91.345 + 7.13) * 43758.5453;
  return x - Math.floor(x);
};

type SkyUniform = 'zenith' | 'horizon' | 'sunColor' | 'sunDir' | 'sunSize';

function SkyDome() {
  const { sky } = useFloorScene();
  const live = useLiveSky();
  const material = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          zenith: { value: new Color() },
          horizon: { value: new Color() },
          sunColor: { value: new Color() },
          sunDir: { value: new Vector3(0, 1, 0) },
          sunSize: { value: 0.9988 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir; uniform float sunSize;
          varying vec3 vDir;
          void main() {
            float h = clamp(vDir.y, 0.0, 1.0);
            vec3 col = mix(horizon, zenith, pow(h, 0.55));
            float d = dot(normalize(vDir), sunDir);
            col = mix(col, sunColor, smoothstep(sunSize - 0.0004, sunSize, d));
            col += sunColor * pow(max(d, 0.0), 64.0) * 0.35;
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );
  // The sky eases between moods, so the uniforms follow the live sky every frame.
  const dome = useRef<Mesh>(null);
  useFrame(() => {
    const shader = dome.current?.material;
    if (!(shader instanceof ShaderMaterial)) return;
    const u = shader.uniforms as Record<SkyUniform, IUniform>;
    (u.zenith.value as Color).copy(live.zenith);
    (u.horizon.value as Color).copy(live.horizon);
    (u.sunColor.value as Color).copy(live.sun);
    (u.sunDir.value as Vector3).copy(live.sunDir);
    u.sunSize.value = sky.stars ? 0.9994 : 0.9988;
  });
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  return <mesh ref={dome} geometry={GEOMETRIES.sphere} material={material} scale={400} renderOrder={-1} />;
}

function Stars() {
  const geometry = useMemo(() => {
    const positions: number[] = [];
    for (let i = 0; i < 700; i++) {
      const a = hash(i) * Math.PI * 2;
      const y = 0.12 + hash(i + 1000) * 0.88;
      const r = Math.sqrt(1 - y * y);
      positions.push(Math.cos(a) * r * 190, y * 190, Math.sin(a) * r * 190);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(positions, 3));
    return g;
  }, []);
  const material = useMemo(() => new PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }), []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return <points geometry={geometry} material={material} />;
}

/**
 * Daytime sky: three.js's Preetham atmosphere with its procedural clouds,
 * lit by the live sun. Hazier and redder as the sun gets low.
 */
function DaySky({ drift }: { drift: boolean }) {
  const live = useLiveSky();
  const sky = useMemo(() => {
    const mesh = new Sky();
    mesh.scale.setScalar(450);
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  const ref = useRef<Mesh>(null);
  useFrame((_, dt) => {
    const shader = ref.current?.material;
    if (!(shader instanceof ShaderMaterial)) return;
    const u = shader.uniforms as Record<string, IUniform | undefined>;
    const low = 1 - Math.min(1, Math.max(0, live.sunDir.y) / 0.6);
    (u.sunPosition?.value as Vector3 | undefined)?.copy(live.sunDir);
    if (u.turbidity) u.turbidity.value = 2.5 + low * 6;
    if (u.rayleigh) u.rayleigh.value = 1 + low * 1.5;
    if (u.mieCoefficient) u.mieCoefficient.value = 0.004 + low * 0.006;
    if (u.time && drift) u.time.value = (u.time.value as number) + dt;
  });
  useEffect(
    () => () => {
      sky.geometry.dispose();
      sky.material.dispose();
    },
    [sky],
  );
  return <primitive ref={ref} object={sky} />;
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/**
 * One bay of facade, per style (the texture repeats once per 3 m bay and
 * 3.5 m storey). The material colour stays white; each tower's tint comes in
 * as a vertex colour.
 */
function facadeTexture(style: number): CanvasTexture | null {
  return canvasTexture(64, (ctx) => {
    if (style === 0) {
      // Dark curtain wall: near-black glass, slim mullions, a faint sky sheen at the top of each pane.
      ctx.fillStyle = '#1d2631';
      ctx.fillRect(0, 0, 64, 64);
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(160,185,210,0.28)');
      g.addColorStop(1, 'rgba(160,185,210,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#4c5560';
      ctx.fillRect(0, 0, 2, 64);
      ctx.fillRect(31, 0, 1, 64);
      ctx.fillStyle = '#2b333d';
      ctx.fillRect(0, 0, 64, 4);
    } else if (style === 1) {
      // Pale stone with a continuous ribbon window per storey.
      ctx.fillStyle = '#c4bcae';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#46525e';
      ctx.fillRect(0, 18, 64, 36);
      ctx.fillStyle = 'rgba(190,210,230,0.22)';
      ctx.fillRect(0, 18, 64, 10);
      ctx.fillStyle = '#8f8a82';
      ctx.fillRect(0, 54, 64, 2);
      ctx.fillRect(32, 18, 1, 36);
    } else if (style === 2) {
      // Blue reflective glass with light mullions and a sky gradient.
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, '#7f9fbd');
      g.addColorStop(1, '#3f5f7d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#c3ccd5';
      ctx.fillRect(0, 0, 64, 3);
      ctx.fillRect(0, 0, 2, 64);
      ctx.fillRect(32, 3, 1, 61);
    } else {
      // Warm concrete with two deep punched windows per bay.
      ctx.fillStyle = '#b4aa9b';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#9a9184';
      ctx.fillRect(0, 0, 64, 6);
      ctx.fillStyle = '#28303a';
      ctx.fillRect(7, 16, 21, 38);
      ctx.fillRect(36, 16, 21, 38);
      ctx.fillStyle = 'rgba(200,215,230,0.15)';
      ctx.fillRect(7, 16, 21, 10);
      ctx.fillRect(36, 16, 21, 10);
    }
  });
}

/** Which windows are lit at night: an 8×8 block of bays, about a third of them warm. */
function litWindowsTexture(): CanvasTexture | null {
  return canvasTexture(256, (ctx) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 64; i++) {
      if (hash(i + 900) > 0.35) continue;
      const [bx, by] = [(i % 8) * 32, Math.floor(i / 8) * 32];
      ctx.fillStyle = `rgba(255,255,255,${String(0.55 + hash(i + 950) * 0.45)})`;
      ctx.fillRect(bx + 3, by + 7, 26, 22);
    }
  });
}

/** One merged mesh per facade style, each tower tinted through vertex colours. */
function cityGeometries(): BufferGeometry[] {
  const byStyle: BufferGeometry[][] = Array.from({ length: FACADE_STYLES }, () => []);
  SKYLINE.forEach((t, i) => {
    const tint = towerTint(i);
    for (const m of towerMasses(t, i)) {
      const box = new BoxGeometry(m.w, m.h, m.d);
      if (m.plain) {
        const uv = box.getAttribute('uv');
        for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.02, 0.02);
      } else {
        facadeUvs(box, m.w, m.h, m.d);
      }
      box.translate(m.x, m.y + m.h / 2, m.z);
      const shade = m.plain ? tint * 0.8 : tint;
      const colors = new Float32Array(box.getAttribute('position').count * 3).fill(shade);
      box.setAttribute('color', new Float32BufferAttribute(colors, 3));
      byStyle[towerStyle(i)]?.push(box);
    }
  });
  return byStyle.map((parts) => {
    const merged = parts.length ? mergeGeometries(parts) : new BufferGeometry();
    parts.forEach((p) => {
      p.dispose();
    });
    return merged;
  });
}

const EMPTY = new BufferGeometry();

function City({ y }: { y: number }) {
  const { floor, sky } = useFloorScene();
  const c = floor.theme.scene;
  const geometries = useMemo(() => cityGeometries(), []);
  const materials = useMemo(() => {
    const night = sky.lampsOn;
    return geometries.map((_, style) => {
      const map = facadeTexture(style);
      // Glass styles are smoother and a little metallic, so they catch the sky.
      const glassy = style === 0 || style === 2;
      const m = new MeshStandardMaterial({ color: map ? '#ffffff' : c.city, vertexColors: true, roughness: glassy ? 0.22 : 0.6, metalness: glassy ? 0.35 : 0.05, map });
      if (night) {
        const lit = litWindowsTexture();
        if (lit) lit.repeat.set(1 / 8, 1 / 8);
        m.emissive.set(c.cityWindow);
        m.emissiveMap = lit;
        m.emissiveIntensity = lit ? 1.4 : 0.15;
      }
      return m;
    });
  }, [geometries, c, sky.lampsOn]);
  useEffect(
    () => () => {
      geometries.forEach((g) => {
        g.dispose();
      });
    },
    [geometries],
  );
  useEffect(
    () => () => {
      materials.forEach((m) => {
        m.map?.dispose();
        m.emissiveMap?.dispose();
        m.dispose();
      });
    },
    [materials],
  );
  return (
    <group name="city" position-y={y}>
      {materials.map((m, i) => (
        <mesh key={i} geometry={geometries[i] ?? EMPTY} material={m} />
      ))}
    </group>
  );
}

/**
 * ACES filmic tone mapping (warmer, with more contrast than AgX) runs a little
 * brighter at the same exposure, so the sky's exposure is scaled to match.
 */
export const ACES_EXPOSURE = 0.82;

/** Applies the live sky's exposure, fog, and background to the renderer. */
function Atmosphere() {
  const { sky } = useFloorScene();
  const live = useLiveSky();
  useFrame(({ gl, scene }) => {
    const exposure = live.exposure * ACES_EXPOSURE;
    if (gl.toneMappingExposure !== exposure) gl.toneMappingExposure = exposure;
    if (scene.background instanceof Color) scene.background.copy(live.horizon);
    if (scene.fog instanceof Fog) {
      scene.fog.color.copy(live.fog);
      scene.fog.near = live.fogNear;
      scene.fog.far = live.fogFar;
    }
  });
  return (
    <>
      <color attach="background" args={[sky.horizon]} />
      <fog attach="fog" args={[sky.fog, sky.fogNear, sky.fogFar]} />
    </>
  );
}

const WARM_WHITE = new Color('#fff3d6');

/**
 * Fake sunlight on the floor under each sunlit window: additive quads cast
 * from the window corners along the sun, with no extra light. Rebuilt only
 * when the sun has moved; fades with the sky's `sunPatch` strength.
 */
function SunlightPatches() {
  const live = useLiveSky();
  const { geometry, material } = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([], 3));
    const m = new MeshBasicMaterial({
      color: WARM_WHITE,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    });
    return { geometry: g, material: m };
  }, []);
  const mesh = useRef<Mesh>(null);
  const castFrom = useRef(new Vector3(0, 0, 0));
  useFrame(() => {
    const m = mesh.current;
    if (!m || !(m.material instanceof MeshBasicMaterial)) return;
    m.material.color.copy(live.sun).lerp(WARM_WHITE, 0.4);
    m.material.opacity = live.sunPatch;
    m.visible = live.sunPatch > 0.01;
    if (castFrom.current.distanceToSquared(live.sunDir) < 1e-6) return;
    castFrom.current.copy(live.sunDir);
    const { x, y, z } = live.sunDir;
    m.geometry.setAttribute('position', new Float32BufferAttribute(patchTriangles(sunPatches([x, y, z]), 0.013), 3));
    m.geometry.computeBoundingSphere();
  });
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return <mesh ref={mesh} name="sunlight" geometry={geometry} material={material} renderOrder={1} visible={false} />;
}

export function Outside() {
  const { floor, sky, reducedMotion } = useFloorScene();
  // Upper floors look down on the street; the ground floor (level 0) is at street level.
  const groundY = -0.1 - floor.level * STOREY_HEIGHT;
  return (
    <group name="outside">
      <Atmosphere />
      {sky.stars && <SkyDome />}
      {sky.stars ? <Stars /> : <DaySky drift={!reducedMotion} />}
      {/* Window light only falls indoors; the roof is in the open sun. */}
      {floor.kind !== 'rooftop' && <SunlightPatches />}
      <StreetGround y={groundY} />
      <StreetTrees y={groundY} trees={STREET_TREES} />
      <City y={groundY} />
    </group>
  );
}

/** Sun (or moon) and sky fill, following the live sky. */
/**
 * The photographed office light (`RoomLighting`) now does most of the fill, so
 * the flat hemisphere and ambient lights are turned down: shade and contrast
 * come from the sun and the room, as in a real office.
 */
export const HEMI_SHARE = 0.35;
export const AMBIENT_SHARE = 0.1;

export function Lights() {
  const { sky } = useFloorScene();
  const { rules } = useSceneQuality();
  const live = useLiveSky();
  const hemi = useRef<HemisphereLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const sun = useRef<DirectionalLight>(null);
  useFrame(() => {
    if (hemi.current) {
      hemi.current.color.copy(live.hemiSky);
      hemi.current.groundColor.copy(live.hemiGround);
      hemi.current.intensity = live.hemiIntensity * HEMI_SHARE;
    }
    if (ambient.current) ambient.current.intensity = live.ambient * AMBIENT_SHARE;
    if (sun.current) {
      sun.current.position.copy(live.sunDir).multiplyScalar(live.sunDistance);
      sun.current.color.copy(live.sun);
      sun.current.intensity = live.sunIntensity;
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={[sky.hemiSky, sky.hemiGround, sky.hemiIntensity * HEMI_SHARE]} />
      <ambientLight ref={ambient} intensity={sky.ambient * AMBIENT_SHARE} />
      <directionalLight
        // The shadow map is allocated once per light, so a new size needs a new light.
        key={rules.shadowMapSize}
        ref={sun}
        position={[...sky.sunPosition]}
        intensity={sky.sunIntensity}
        color={sky.sun}
        castShadow
        shadow-mapSize={[rules.shadowMapSize, rules.shadowMapSize]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-far={60}
      />
    </>
  );
}
