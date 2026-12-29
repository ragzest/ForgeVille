import { Suspense, useMemo } from 'react';
import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace, TorusGeometry, type Texture } from 'three';
import { floorBadge, floorTitle, useBuilding } from './building.ts';
import { useFloorScene } from './floorScene.ts';
import { glowLayerWhen } from './glow.ts';
import { InstancedBatch } from './InstancedProps.tsx';
import { batchParts } from './instancing.ts';
import { interactProps } from './interactable.ts';
import { FLOOR, WALL } from './layout.ts';
import { GEOMETRIES, glow, surface } from './materials.ts';
import { PottedPlants } from './PottedPlants.tsx';
import { assetUrl } from './assets.ts';
import { InstancedModel } from './InstancedModel.tsx';
import { byModel } from './lounge.ts';
import { ColorRugs } from './ColorRugs.tsx';
import { BED_PLANTS, BRAND_WALL, DIRECTORY, LOOP_PENDANT, MISSION_MODELS, MISSION_POT, MISSION_RECOLOR, MISSION_RUGS, PLANTS, VIDEO_WALL, missionControlProps, type WallModel } from './missionControl.ts';
import { useSceneQuality } from './qualityContext.ts';
import { RoomShell } from './Shell.tsx';
import { Solid } from './Solid.tsx';
import { usePaintedTexture } from './useTexture.ts';
import { STATUS_TARGET } from '../features/mission-control/missionControl.ts';
import { MeshStandardMaterial } from 'three';
import { SURFACE_SETS, surfaceMaps, tint } from './textures.ts';

let stoneFloor: MeshStandardMaterial | null = null;
/**
 * Dark polished stone for the ground floor (photos 3 and 4): the concrete
 * set's grain under a deep grey, low roughness so it picks up soft
 * reflections from the environment. One plane, laid 2 mm over the shared
 * floor and under every rug.
 */
function polishedStone(): MeshStandardMaterial {
  if (stoneFloor) return stoneFloor;
  const maps = surfaceMaps(SURFACE_SETS.concrete, FLOOR.width / 1.6, FLOOR.depth / 1.6);
  stoneFloor = new MeshStandardMaterial({
    color: maps.map ? tint('#45464A') : '#3C3D40',
    map: maps.map,
    normalMap: maps.normalMap,
    roughness: 0.26,
    metalness: 0.05,
    envMapIntensity: 1.2,
  });
  return stoneFloor;
}

/**
 * The ground floor: mission control for the CEO and the owner. The video wall
 * paints every project from the portfolio (the same counts as each floor's
 * board) and opens the mission control panel. The rest is the lobby: reception
 * under the company name, a visitor lounge, the CEO's glass office, the
 * boardroom, and a building directory by the lifts.
 */

const HD = FLOOR.depth / 2;
const BEZEL = surface('#121316', 'satin');
const BRASS = surface('#b8925a', 'metal');
const DARK_PANEL = surface('#23262b', 'satin');

function canvas2d(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? [canvas, ctx] : null;
}

const FONT = '"Fredoka Variable", "Inter", system-ui, sans-serif';
const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

function texture(canvas: HTMLCanvasElement): Texture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The video wall: a header with totals, then one tile per project floor. */
function paintWall(model: WallModel, accent: string): Texture | null {
  const W = 2048;
  const H = Math.round((W * VIDEO_WALL.height) / VIDEO_WALL.width);
  const made = canvas2d(W, H);
  if (!made) return null;
  const [canvas, ctx] = made;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0d1522');
  bg.addColorStop(1, '#070b12');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = `600 64px ${FONT}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(model.title, 60, 100);
  ctx.font = `400 30px ${FONT}`;
  ctx.fillStyle = accent;
  ctx.fillText(model.source, 60, 145);

  const totals: [string, number, string][] = [
    ['Projects', model.totals.projects, '#e8edf5'],
    ['In progress', model.totals.inProgress, '#5cc8ff'],
    ['In review', model.totals.inReview, '#c79bff'],
    ['Blocked', model.totals.blocked, model.totals.blocked > 0 ? '#ff6b6b' : '#8a94a6'],
    ['Open PRs', model.totals.openPullRequests, '#7ee0a1'],
  ];
  totals.forEach(([label, n, color], i) => {
    const x = 760 + i * 250;
    ctx.fillStyle = color;
    ctx.font = `600 64px ${MONO}`;
    ctx.fillText(String(n), x, 100);
    ctx.fillStyle = '#8a94a6';
    ctx.font = `400 26px ${FONT}`;
    ctx.fillText(label, x, 140);
  });

  const top = 190;
  const gap = 28;
  const count = Math.max(1, model.tiles.length);
  const cols = Math.min(count, 4);
  const rows = Math.ceil(count / cols);
  const tw = (W - 120 - gap * (cols - 1)) / cols;
  const th = (H - top - 50 - gap * (rows - 1)) / rows;
  if (model.tiles.length === 0) {
    ctx.fillStyle = '#8a94a6';
    ctx.font = `400 40px ${FONT}`;
    ctx.fillText('No projects yet. Create one to open its floor.', 60, top + 80);
  }
  model.tiles.forEach((tile, i) => {
    const x = 60 + (i % cols) * (tw + gap);
    const y = top + Math.floor(i / cols) * (th + gap);
    ctx.fillStyle = tile.blocked > 0 || tile.attention ? 'rgba(255,107,107,0.10)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x, y, tw, th);
    ctx.fillStyle = tile.blocked > 0 || tile.attention ? '#ff6b6b' : accent;
    ctx.fillRect(x, y, 8, th);
    ctx.fillStyle = '#f4f1ea';
    ctx.font = `600 44px ${FONT}`;
    ctx.fillText(`${tile.badge} · ${tile.name}`, x + 32, y + 64, tw - 48);
    ctx.fillStyle = '#8a94a6';
    ctx.font = `400 26px ${MONO}`;
    ctx.fillText(tile.repo ?? 'No repo connected', x + 32, y + 104, tw - 48);
    const stats: [string, number, string][] = [
      ['In progress', tile.inProgress, '#5cc8ff'],
      ['Review', tile.inReview, '#c79bff'],
      ['Blocked', tile.blocked, tile.blocked > 0 ? '#ff6b6b' : '#8a94a6'],
      ['PRs', tile.openPullRequests, '#7ee0a1'],
    ];
    const sw = (tw - 64) / stats.length;
    stats.forEach(([label, n, color], s) => {
      const sx = x + 32 + s * sw;
      ctx.fillStyle = color;
      ctx.font = `600 56px ${MONO}`;
      ctx.fillText(String(n), sx, y + th - 70);
      ctx.fillStyle = '#8a94a6';
      ctx.font = `400 22px ${FONT}`;
      ctx.fillText(label, sx, y + th - 36);
    });
    if (tile.attention) {
      ctx.fillStyle = '#ffb4b4';
      ctx.font = `400 24px ${FONT}`;
      ctx.fillText(tile.attention, x + 32, y + 142, tw - 48);
    }
  });
  return texture(canvas);
}

/** Brass company name on a dark panel behind reception. */
function paintBrand(): Texture | null {
  const made = canvas2d(1024, Math.round((1024 * BRAND_WALL.height) / BRAND_WALL.width));
  if (!made) return null;
  const [canvas, ctx] = made;
  ctx.fillStyle = '#23262b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#d7b47a';
  ctx.font = `600 120px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ForgeVille', canvas.width / 2, canvas.height / 2 - 10);
  ctx.fillStyle = '#9aa0a8';
  ctx.font = `400 28px ${FONT}`;
  ctx.fillText('AI SOFTWARE ENGINEERING', canvas.width / 2, canvas.height - 30);
  return texture(canvas);
}

/** The building directory: every floor, top first, with who is there. */
function paintDirectory(lines: readonly [string, string][]): Texture | null {
  const W = 512;
  const H = Math.round((W * DIRECTORY.height) / DIRECTORY.width);
  const made = canvas2d(W, H);
  if (!made) return null;
  const [canvas, ctx] = made;
  ctx.fillStyle = '#0c0f14';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f4f1ea';
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText('Directory', 32, 64);
  const step = (H - 120) / Math.max(lines.length, 1);
  lines.forEach(([badge, text], i) => {
    const y = 120 + i * step + step / 2;
    ctx.fillStyle = '#d7b47a';
    ctx.font = `600 40px ${MONO}`;
    ctx.fillText(badge, 32, y);
    ctx.fillStyle = '#dfe3ea';
    ctx.font = `400 28px ${FONT}`;
    ctx.fillText(text, 96, y, W - 120);
  });
  return texture(canvas);
}

const screenMaterial = (map: Texture | null) => new MeshBasicMaterial({ map, color: map ? '#ffffff' : '#0d1522', toneMapped: false });

const LOOP_METAL = surface('#151619', 'satin');
const LOOP_GLOW = glow('#FFD9A8');
const LOOP_RING = new TorusGeometry(1, 0.012, 6, 96);
const LOOP_LIGHT = new TorusGeometry(1, 0.006, 4, 96);

/** A floating loop pendant: two thin black rings with a warm glowing inner line, one tilted, on fine wires. */
function LoopPendant() {
  const { x, y, z, radius } = LOOP_PENDANT;
  const rings: [number, number, number, number][] = [
    [0, 0, 0, radius],
    [0.12, 0.18, 0.1, radius * 0.72],
  ];
  return (
    <group name="loop-pendant" position={[x, y, z]}>
      {rings.map(([dy, tx, tz, r], i) => (
        <group key={i} position={[0, dy, 0]} rotation={[Math.PI / 2 + tx, 0, tz]} scale={[r, r, r]}>
          <mesh geometry={LOOP_RING} material={LOOP_METAL} />
          <mesh geometry={LOOP_LIGHT} material={LOOP_GLOW} position={[0, 0, -0.012 / r]} />
        </group>
      ))}
      {[0, 1, 2, 3].map((k) => {
        const a = (k * Math.PI) / 2 + 0.4;
        const len = WALL.height - y;
        return <mesh key={k} geometry={GEOMETRIES.box} material={LOOP_METAL} position={[Math.cos(a) * radius * 0.9, len / 2, Math.sin(a) * radius * 0.9]} scale={[0.003, len, 0.003]} />;
      })}
    </group>
  );
}

export interface MissionControlFloorProps {
  readonly wall: WallModel;
  /** Who works on each project floor, keyed by floor id. */
  readonly occupants: Readonly<Record<string, string>>;
}

export function MissionControlFloor({ wall, occupants }: MissionControlFloorProps) {
  const { materials, floor } = useFloorScene();
  const { rules } = useSceneQuality();
  const batches = useMemo(() => batchParts(missionControlProps(materials), rules.smallPropShadows), [materials, rules.smallPropShadows]);

  const wallKey = JSON.stringify(wall);
  const wallTexture = usePaintedTexture(wallKey, () => paintWall(wall, floor.theme.accent));
  const wallMaterial = useMemo(() => screenMaterial(wallTexture), [wallTexture]);
  const brandTexture = usePaintedTexture('brand', paintBrand);
  const brandMaterial = useMemo(() => new MeshBasicMaterial({ map: brandTexture, color: brandTexture ? '#ffffff' : '#23262b' }), [brandTexture]);
  const building = useBuilding();
  const lines = useMemo(
    () =>
      [...building].reverse().map((f): [string, string] => [floorBadge(f), f.kind === 'project' ? (occupants[f.id] ?? `${f.theme.name} · vacant`) : floorTitle(f).replace('Ground · ', '')]),
    [occupants, building],
  );
  const directoryTexture = usePaintedTexture(JSON.stringify(lines), () => paintDirectory(lines));
  const directoryMaterial = useMemo(() => screenMaterial(directoryTexture), [directoryTexture]);
  const handlers = useMemo(() => interactProps(STATUS_TARGET), []);
  const models = useMemo(() => byModel(MISSION_MODELS), []);

  const { x, z, width, height, bottom } = VIDEO_WALL;
  return (
    <group name="mission-control">
      <RoomShell zones={false} />
      <mesh geometry={GEOMETRIES.plane} material={polishedStone()} rotation-x={-Math.PI / 2} position-y={0.002} scale={[FLOOR.width, FLOOR.depth, 1]} receiveShadow />
      <PottedPlants spots={PLANTS} potColor={MISSION_POT} />
      <ColorRugs rugs={MISSION_RUGS} />
      <PottedPlants spots={BED_PLANTS} potColor={MISSION_POT} lift={0.2} />
      <LoopPendant />
      {models.map(([model, placements]) => (
        <Suspense key={model} fallback={null}>
          <InstancedModel url={assetUrl('furniture', model)} placements={placements} recolor={MISSION_RECOLOR[model]} />
        </Suspense>
      ))}
      {batches.map((batch) => (
        <InstancedBatch key={batch.key} batch={batch} />
      ))}
      {/* Video wall: a thin black bezel and the painted portfolio, facing east. */}
      <group name="video-wall" userData={{ interactiveId: STATUS_TARGET.id }} {...handlers}>
        <Solid material={BEZEL} position={[x + 0.03, bottom + height / 2, z]} scale={[0.06, height + 0.08, width + 0.08]} castShadow={false} />
        <mesh ref={glowLayerWhen(true)} geometry={GEOMETRIES.plane} material={wallMaterial} position={[x + 0.065, bottom + height / 2, z]} rotation-y={Math.PI / 2} scale={[width, height, 1]} />
      </group>
      {/* Company name behind reception, on the south wall. */}
      <Solid material={DARK_PANEL} position={[BRAND_WALL.x, BRAND_WALL.y, HD - 0.1]} scale={[BRAND_WALL.width + 0.1, BRAND_WALL.height + 0.1, 0.06]} castShadow={false} />
      <mesh geometry={GEOMETRIES.plane} material={brandMaterial} position={[BRAND_WALL.x, BRAND_WALL.y, HD - 0.135]} rotation-y={Math.PI} scale={[BRAND_WALL.width, BRAND_WALL.height, 1]} />
      <Solid material={BRASS} position={[BRAND_WALL.x, BRAND_WALL.y - BRAND_WALL.height / 2 - 0.08, HD - 0.12]} scale={[BRAND_WALL.width + 0.1, 0.03, 0.08]} castShadow={false} />
      {/* Building directory beside the lifts. */}
      <Solid material={BEZEL} position={[DIRECTORY.x, DIRECTORY.bottom + DIRECTORY.height / 2, HD - 0.04]} scale={[DIRECTORY.width + 0.06, DIRECTORY.height + 0.06, 0.05]} castShadow={false} />
      <mesh geometry={GEOMETRIES.plane} material={directoryMaterial} position={[DIRECTORY.x, DIRECTORY.bottom + DIRECTORY.height / 2, HD - 0.07]} rotation-y={Math.PI} scale={[DIRECTORY.width, DIRECTORY.height, 1]} />
    </group>
  );
}
