import { Canvas } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { useWorkflow } from '../store/context.ts';
import { interactionStore, useInteraction } from '../store/interaction.ts';
import { useEffectiveTier, useQuality } from '../store/quality.ts';
import { navigationStore, useNavigation } from '../store/navigation.ts';
import { floorById, useBuilding, floorSnapshot, floorTitle, occupantOf } from './building.ts';
import { MissionControlFloor } from './MissionControl.tsx';
import { VIDEO_WALL_FOOTPRINT, missionControlColliders, wallModel } from './missionControl.ts';
import { portfolio } from '../office/portfolio.ts';
import { STATUS_TARGET } from '../features/mission-control/missionControl.ts';
import { floorSky } from './dayCycle.ts';
import { Characters } from './characters/Characters.tsx';
import { MeetingRoom } from './meeting/MeetingRoom.tsx';
import { meetingRoomModel } from './meeting/meetingRoom.ts';
import { characterModels, sessionCharacters } from './characters/models.ts';
import { floorDesks } from './deskViews.ts';
import { Furniture } from './Furniture.tsx';
import { GameProps } from './games/GameProps.tsx';
import { gameTargets, isGameId } from '../games/catalog.ts';
import { AmbientOcclusion } from './AmbientOcclusion.tsx';
import { GlowPass } from './GlowPass.tsx';
import { interactionTargets } from './interaction.ts';
import { lockPointer } from './interactable.ts';
import { LiveSkyProvider } from './LiveSkyProvider.tsx';
import { PLAYER_SPAWN, VACANT_FLOOR_LANDMARKS, deskAssignments, playerColliders } from './layout.ts';
import { Rooftop } from './Rooftop.tsx';
import { rooftopColliders } from './rooftop.ts';
import { Lights, Outside } from './Outside.tsx';
import { EYE_HEIGHT } from './player/movement.ts';
import { PlayerRig } from './player/PlayerRig.tsx';
import { PerfProbe } from './PerfProbe.tsx';
import { TIER_RULES, effectiveDpr, forcesAmbientOcclusion, isPhone, isSoftwareRenderer } from './quality.ts';

const PHONE =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && isPhone(window.matchMedia('(pointer: coarse)').matches, window.screen.width, window.screen.height);
import { QualityContext } from './qualityContext.ts';
import { boardForLevel, boardKey } from './board/officeBoard.ts';
import { useOfficeState } from '../office/useOfficeState.ts';
import { tabletFace } from './screens/tablet.ts';
import { projectOnFloor } from '../office/officeState.ts';
import { liveScreen, liveTeam } from './liveFloor.ts';
import { liveStatusTiles, qaDisplay, statusTiles } from './screens/displays.ts';
import { screenModel } from './screens/screenModel.ts';
import { SceneAudit } from './SceneAudit.tsx';
import { RoomShell } from './Shell.tsx';
import { Decor } from './Decor.tsx';
import { RoomLighting } from './RoomLighting.tsx';
import { FloorSceneProvider } from './Solid.tsx';

export interface OfficeCanvasProps {
  /** Called once the WebGL canvas has been created. */
  onReady: () => void;
  reducedMotion: boolean;
}

/**
 * The office: one floor of the building, its room, furniture, characters, the
 * view outside, and the first-person player. Everything shown is derived from
 * the snapshot and the current floor; nothing here writes workflow state.
 */
export function OfficeCanvas({ onReady, reducedMotion }: OfficeCanvasProps) {
  // Read the store outside the Canvas and pass plain props in.
  const snapshot = useWorkflow((s) => s.snapshot);
  const office = useOfficeState();
  const building = useBuilding();
  const floorId = useNavigation((s) => s.floor);
  const floor = floorById(floorId);
  // A live building shows the user's project on this floor; the demo, the simulated team.
  const liveProject = office.mode === 'live' && floor.kind === 'project' ? projectOnFloor(office, floor.level) : null;
  const simulated = occupantOf(snapshot, floorId);
  const occupantName = office.mode === 'live' ? (liveProject?.name ?? null) : (simulated?.name ?? null);
  const vacant = occupantName === null;
  const followClock = useNavigation((s) => s.followClock);
  const clock = snapshot.clock.now;
  const sky = useMemo(() => floorSky(floor.theme, followClock, clock), [floor, followClock, clock]);

  const scene = useMemo(() => {
    // Everything on this floor reads the floor's slice of the snapshot.
    const here = floorSnapshot(snapshot, floorId);
    // Live floors seat the people GitHub shows on open work; their monitors say what they are on.
    const team = liveProject ? liveTeam(liveProject) : here.agents;
    const officeDesks = projectOnFloor(office, floor.level)?.desks ?? [];
    const desks = floorDesks(
      deskAssignments(team).map((desk) => {
        const name = team.find((a) => a.id === desk.agentId)?.name ?? desk.agentId;
        return {
          slot: desk.slot,
          desk,
          name,
          screen: liveProject ? liveScreen(here, liveProject, desk.agentId) : screenModel(here, desk.agentId),
          // Desk ids are `desk:<agent>` and `desk:gh:<login>`, the same on both sides.
          tablet: tabletFace(officeDesks.find((d) => d.id === `desk:${desk.agentId}`)?.tablet ?? null, name),
        };
      }),
    );
    const qa = vacant ? { heading: null, rows: [] } : qaDisplay(here);
    const row = liveProject ? portfolio(office).rows.find((r) => r.projectId === liveProject.id) : undefined;
    const tiles = vacant ? [] : row ? liveStatusTiles(row) : statusTiles(here);
    const source = liveProject ? 'From GitHub' : undefined;
    const statusTitle = occupantName ? `${occupantName} · status` : `${floorTitle(floor)} · vacant`;
    return {
      desks,
      // A live floor seats someone only at the owner's real coding sessions; GitHub people's desks stay empty.
      characters: vacant ? [] : liveProject ? sessionCharacters(team, officeDesks, reducedMotion) : characterModels(here, reducedMotion),
      meetingRoom: vacant || liveProject || floor.kind !== 'project' ? null : meetingRoomModel(here),
      targets:
        floor.kind === 'mission-control'
          ? [...interactionTargets([], VACANT_FLOOR_LANDMARKS), { id: STATUS_TARGET.id, label: 'Mission control wall', footprint: VIDEO_WALL_FOOTPRINT }]
          : vacant || floor.kind !== 'project'
            ? interactionTargets([], VACANT_FLOOR_LANDMARKS)
            : [...interactionTargets(team), ...gameTargets()],
      plaque: occupantName ?? `${floor.theme.name} · vacant`,
      qa: { display: qa, key: `${floor.id}|${JSON.stringify(qa)}` },
      status: { title: statusTitle, tiles, key: `${floor.id}|${statusTitle}|${JSON.stringify(tiles)}|${source ?? ''}`, ...(source ? { source } : {}) },
    };
  }, [snapshot, office, liveProject, occupantName, vacant, floor, floorId, reducedMotion]);

  // The whiteboard reads the office state: real GitHub work on live floors, the simulation in the demo.
  const wall = useMemo(() => {
    const b = boardForLevel(office, floor.level, floor.theme.name);
    return { board: b, key: `${floor.id}|${boardKey(b)}` };
  }, [office, floor]);

  // Mission control reads every project from OfficeState, the same source as each floor's board.
  const mission = useMemo(() => {
    const wall = wallModel(portfolio(office));
    const occupants: Record<string, string> = {};
    for (const f of building) {
      const p = f.kind === 'project' ? projectOnFloor(office, f.level) : null;
      if (p) occupants[f.id] = p.name;
    }
    return { wall, occupants };
  }, [office, building]);

  // The roof has its own obstacles; every other floor shares the office plan.
  const colliders = useMemo(() => (floor.kind === 'rooftop' ? rooftopColliders() : floor.kind === 'mission-control' ? missionControlColliders() : playerColliders()), [floor.kind]);

  // The selected card is outlined on the wall too; only the board repaints when it changes.
  const selectedTaskId = useNavigation((s) => s.selectedTaskId);
  const board = useMemo(
    () => ({ ...wall, selected: selectedTaskId, key: `${wall.key}|${selectedTaskId ?? ''}` }),
    [wall, selectedTaskId],
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Graphics quality: presentation only, read outside the Canvas like the rest.
  const tier = useEffectiveTier();
  const auto = useQuality((s) => s.setting === 'auto');
  const quality = useMemo(() => ({ tier, rules: TIER_RULES[tier] }), [tier]);
  const { rules } = quality;
  // Without a GPU every pixel is shaded on the CPU, so draw fewer of them.
  const [software, setSoftware] = useState(false);

  // A mini-game covers the office, so the office stops drawing until it closes.
  const playing = useInteraction((s) => isGameId(s.open?.id ?? ''));

  return (
    <Canvas
      frameloop={playing ? 'never' : 'always'}
      shadows={{ type: PCFShadowMap }}
      dpr={effectiveDpr(rules.dpr, software, PHONE)}
      gl={{ toneMapping: ACESFilmicToneMapping, antialias: true }}
      camera={{ position: [PLAYER_SPAWN.x, EYE_HEIGHT, PLAYER_SPAWN.z], fov: 72, near: 0.05, far: 900 }}
      onCreated={(state) => {
        canvasRef.current = state.gl.domElement;
        const ctx = state.gl.getContext();
        // Recent Chrome reports the real renderer as RENDERER; older browsers need the debug extension.
        const info = ctx.getExtension('WEBGL_debug_renderer_info');
        const renderer = `${String(ctx.getParameter(ctx.RENDERER))} ${info ? String(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''}`;
        setSoftware(isSoftwareRenderer(renderer));
        onReady();
      }}
      // A click on empty space locks the pointer; clicks on objects activate them instead.
      onPointerMissed={(e) => {
        // Only in walk mode, and not over an open terminal: the overview is for looking, not mouse look.
        const walking = navigationStore.getState().view === 'walk' && !interactionStore.getState().terminal;
        if (e.button === 0 && canvasRef.current && walking) {
          lockPointer(canvasRef.current);
        }
      }}
      aria-label={`3D office, ${floorTitle(floor)}`}
      data-quality={tier}
      data-renderer={software ? 'software' : 'gpu'}
    >
      <QualityContext.Provider value={quality}>
      <FloorSceneProvider floor={floor} interactive={!vacant} reducedMotion={reducedMotion} sky={sky}>
        <LiveSkyProvider>
          <RoomLighting />
          <Lights />
          <Outside />
          {floor.kind === 'rooftop' && <Rooftop />}
          {floor.kind === 'mission-control' && <MissionControlFloor wall={mission.wall} occupants={mission.occupants} />}
          {floor.kind === 'project' && (
            <>
              <RoomShell />
              <Furniture desks={scene.desks} plaque={scene.plaque} board={board} qa={scene.qa} status={scene.status} />
              <Decor desks={scene.desks} />
              <GameProps />
              {scene.meetingRoom ? <MeetingRoom model={scene.meetingRoom} /> : null}
              <Characters characters={scene.characters} />
            </>
          )}
          <PlayerRig targets={scene.targets} colliders={colliders} />
          <SceneAudit />
          <PerfProbe auto={auto} tier={tier} />
          {/* Software rendering (no GPU) would pay double for a subtle effect: skip it there, unless `?debug=ao`. */}
      {rules.ao && (!software || forcesAmbientOcclusion(window.location.search)) && <AmbientOcclusion glow={rules.glow} />}
          {rules.glow && <GlowPass />}
        </LiveSkyProvider>
      </FloorSceneProvider>
      </QualityContext.Provider>
    </Canvas>
  );
}

export default OfficeCanvas;
