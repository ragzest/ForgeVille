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
  CylinderGeometry,
  IcosahedronGeometry,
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
import { GEOMETRIES, surface } from './materials.ts';
import { useFloorScene } from './floorScene.ts';
import { useSceneQuality } from './qualityContext.ts';
import { patchTriangles, sunPatches } from './sunlight.ts';
import { BAY, STOREY, facadeUvs } from './city.ts';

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

function Ground({ y }: { y: number }) {
  const { floor } = useFloorScene();
  const live = useLiveSky();
  const road = useMemo(() => surface(new Color(floor.theme.scene.ground).offsetHSL(0, -0.25, -0.12).getStyle()), [floor]);
  // The ground is unlit, so it dims with the sky by hand: its own material, shaded every frame.
  const painted = useMemo(() => new Color(floor.theme.scene.ground), [floor]);
  const ground = useMemo(() => new MeshBasicMaterial({ color: painted }), [painted]);
  const mesh = useRef<Mesh>(null);
  useFrame(() => {
    const m = mesh.current?.material;
    if (m instanceof MeshBasicMaterial) m.color.copy(painted).multiplyScalar(live.outdoorShade);
  });
  useEffect(
    () => () => {
      ground.dispose();
    },
    [ground],
  );
  return (
    <group position-y={y}>
      <mesh ref={mesh} geometry={GEOMETRIES.plane} material={ground} rotation-x={-Math.PI / 2} scale={[600, 600, 1]} />
      {/* A road loop around the block. */}
      {[-18, 18].map((z) => (
        <mesh key={`h${String(z)}`} geometry={GEOMETRIES.plane} material={road} rotation-x={-Math.PI / 2} position={[0, 0.02, z]} scale={[200, 5, 1]} />
      ))}
      {[-22, 22].map((x) => (
        <mesh key={`v${String(x)}`} geometry={GEOMETRIES.plane} material={road} rotation-x={-Math.PI / 2} position={[x, 0.03, 0]} scale={[5, 200, 1]} />
      ))}
    </group>
  );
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

/** One bay of curtain wall: a light frame around a dark glass pane, with a spandrel band. */
function facadeTexture(): CanvasTexture | null {
  return canvasTexture(64, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#3b4652';
    ctx.fillRect(5, 14, 54, 44);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(5, 14, 54, 10);
    ctx.fillStyle = '#d0d0d0';
    ctx.fillRect(31, 14, 2, 44);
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

function Trees({ y }: { y: number }) {
  const { materials } = useFloorScene();
  const trunk = surface('#5a4030', 'matte');
  const { trunks, crowns } = useMemo(() => {
    const trunkParts: BufferGeometry[] = [];
    const crownParts: BufferGeometry[] = [];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + hash(i + 300) * 0.15;
      const r = 26 + hash(i + 310) * 12;
      const s = 1.6 + hash(i + 320) * 1.4;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      trunkParts.push(new CylinderGeometry(0.12 * s, 0.18 * s, 1.6 * s, 6).translate(x, 0.8 * s, z));
      for (let k = 0; k < 3; k++) {
        const c = new IcosahedronGeometry(0.9 * s * (1 - k * 0.18), 1);
        c.translate(x + (hash(i * 3 + k) - 0.5) * s, (2 + k * 0.7) * s, z + (hash(i * 5 + k) - 0.5) * s);
        crownParts.push(c);
      }
    }
    const merge = (parts: BufferGeometry[]) => {
      const merged = mergeGeometries(parts);
      parts.forEach((p) => {
        p.dispose();
      });
      return merged;
    };
    return { trunks: merge(trunkParts), crowns: merge(crownParts) };
  }, []);
  useEffect(
    () => () => {
      trunks.dispose();
      crowns.dispose();
    },
    [trunks, crowns],
  );
  return (
    <group position-y={y} name="trees">
      <mesh geometry={trunks} material={trunk} />
      <mesh geometry={crowns} material={materials.leafDark} />
    </group>
  );
}

function City({ y }: { y: number }) {
  const { floor, sky } = useFloorScene();
  const c = floor.theme.scene;
  const geometry = useMemo(() => {
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + hash(i) * 0.08;
      const r = 48 + hash(i + 100) * 40;
      const h = Math.round((8 + hash(i + 200) * 34) / STOREY) * STOREY;
      const w = 6 + Math.round(hash(i + 400) * 3) * BAY;
      const d = 6 + Math.round(hash(i + 500) * 3) * BAY;
      const box = new BoxGeometry(w, h, d);
      facadeUvs(box, w, h, d);
      box.translate(0, h / 2, 0);
      box.rotateY(-a);
      box.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      parts.push(box);
    }
    const merged = mergeGeometries(parts);
    parts.forEach((p) => {
      p.dispose();
    });
    return merged;
  }, []);
  const material = useMemo(() => {
    const night = sky.lampsOn;
    const m = new MeshStandardMaterial({ color: c.city, roughness: 0.35, metalness: 0.2, map: facadeTexture() });
    if (night) {
      const lit = litWindowsTexture();
      if (lit) lit.repeat.set(1 / 8, 1 / 8);
      m.emissive.set(c.cityWindow);
      m.emissiveMap = lit;
      m.emissiveIntensity = lit ? 1.4 : 0.15;
    }
    return m;
  }, [c, sky.lampsOn]);
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  useEffect(
    () => () => {
      material.map?.dispose();
      material.emissiveMap?.dispose();
      material.dispose();
    },
    [material],
  );
  return <mesh name="city" position-y={y} geometry={geometry} material={material} />;
}

/** Applies the live sky's exposure, fog, and background to the renderer. */
function Atmosphere() {
  const { sky } = useFloorScene();
  const live = useLiveSky();
  useFrame(({ gl, scene }) => {
    if (gl.toneMappingExposure !== live.exposure) gl.toneMappingExposure = live.exposure;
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
  // Upper floors look down on the street.
  const groundY = -0.1 - (floor.level - 1) * STOREY_HEIGHT;
  return (
    <group name="outside">
      <Atmosphere />
      {sky.stars && <SkyDome />}
      {sky.stars ? <Stars /> : <DaySky drift={!reducedMotion} />}
      <SunlightPatches />
      <Ground y={groundY} />
      <Trees y={groundY} />
      <City y={groundY} />
    </group>
  );
}

/** Sun (or moon) and sky fill, following the live sky. */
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
      hemi.current.intensity = live.hemiIntensity;
    }
    if (ambient.current) ambient.current.intensity = live.ambient;
    if (sun.current) {
      sun.current.position.copy(live.sunDir).multiplyScalar(live.sunDistance);
      sun.current.color.copy(live.sun);
      sun.current.intensity = live.sunIntensity;
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={[sky.hemiSky, sky.hemiGround, sky.hemiIntensity]} />
      <ambientLight ref={ambient} intensity={sky.ambient} />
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
